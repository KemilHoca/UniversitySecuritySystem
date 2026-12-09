// Kampüs girişi denetleyicisi (Kuzey veya Güney). Görevleri:
//  - Kart / QR / plaka olaylarını merkeze iletmek ve YALNIZCA merkezin "izin"
//    kararıyla kapıyı açmak. Merkeze ulaşılamazsa otomatik doğrulama durur;
//    doğrulanamayan istek ASLA otomatik onaylanmaz.
//  - Terminalden gelen açma komutlarını çekip uygulamak.
//  - Fiziksel (kablolu) manuel düğme olaylarını kaydetmek: bağlantı varsa hemen,
//    yoksa yerel kuyruğa yazıp bağlantı gelince aktarmak.
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { CentralClient, CentralRejectedError, CentralUnavailableError } from '../central/CentralClient.ts'
import type { GateHardware } from '../hardware/GateHardware.ts'
import type { PlateReader } from '../hardware/PlateReader.ts'
import { OfflineQueue } from '../offline/OfflineQueue.ts'
import type { AccessDecision, ControllerConfig, Direction, GateCommand, LogEntry, LogLevel, OfflineEvent } from '../types.ts'

export interface ScanResult {
  outcome: 'izin' | 'ret' | 'dogrulanamadi' | 'hata'
  message: string
  decision?: AccessDecision
}

const REASON_LABELS: Record<string, string> = {
  bilinmeyen_kart: 'Bilinmeyen kart', pasif_kart: 'Pasif kart', pasif_kullanici: 'Pasif kullanıcı', kapali_saat: 'Kapalı saat',
  arac_izni_yok: 'Araç izni yok', bilinmeyen_plaka: 'Kayıtsız plaka', qr_gecersiz: 'Geçersiz QR', qr_suresi_doldu: 'QR süresi doldu',
  qr_tekrar_kullanim: 'QR tekrar kullanımı', qr_rol_kapali: 'QR bu rol için kapalı', ziyaret_bulunamadi: 'Açık ziyaret yok', nokta_pasif: 'Geçiş noktası pasif',
}

export class Controller extends EventEmitter {
  online = false
  private heartbeatTimer?: NodeJS.Timeout
  private pollTimer?: NodeJS.Timeout
  private polling = false
  private flushing = false
  readonly logs: LogEntry[] = []

  constructor(
    readonly config: ControllerConfig,
    readonly central: CentralClient,
    readonly hardware: GateHardware,
    readonly queue: OfflineQueue,
    plateReader?: PlateReader,
  ) {
    super()
    hardware.onPhysicalButton((code, direction) => void this.recordPhysicalOpen(code, direction))
    plateReader?.onReading((barrier, reading) => void this.readPlate(barrier, reading.plate, reading.confidence, reading.source))
  }

  // ------------------------------------------------------------------ yaşam döngüsü
  start(heartbeatMs = 5000, pollMs = 1000): void {
    void this.heartbeat()
    this.heartbeatTimer = setInterval(() => void this.heartbeat(), heartbeatMs)
    this.pollTimer = setInterval(() => void this.pollCommands(), pollMs)
  }

  stop(): void {
    clearInterval(this.heartbeatTimer)
    clearInterval(this.pollTimer)
  }

  setNetworkDown(down: boolean): void {
    this.central.networkDown = down
    this.log(down ? 'uyari' : 'bilgi', down ? 'Ağ bağlantısı kesildi (simülasyon). Otomatik kart/QR doğrulaması durdu.' : 'Ağ bağlantısı geri geldi (simülasyon).')
    if (down) this.setOnline(false)
    else void this.heartbeat()
  }

  private setOnline(value: boolean): void {
    if (this.online === value) return
    this.online = value
    this.log(value ? 'bilgi' : 'uyari', value ? 'Merkez sunucuya bağlanıldı.' : 'Merkez sunucuya ulaşılamıyor: ÇEVRİMDIŞI mod. Yalnızca fiziksel manuel kontrol çalışır.')
    this.emit('durum')
    if (value) void this.flushQueue()
  }

  private async heartbeat(): Promise<void> {
    try {
      await this.central.call('sinyal')
      this.setOnline(true)
    } catch (e) {
      if (e instanceof CentralUnavailableError) this.setOnline(false)
      else this.log('hata', `Sinyal reddedildi: ${(e as Error).message}`)
    }
  }

  // ------------------------------------------------------------------ yardımcılar
  log(level: LogLevel, message: string): void {
    const entry: LogEntry = { zaman: new Date().toISOString(), denetleyici: this.config.kod, seviye: level, mesaj: message }
    this.logs.unshift(entry)
    this.logs.length = Math.min(this.logs.length, 300)
    this.emit('log', entry)
  }

  /** "K-T1-DIS" → { gate: "K-T1", direction: "giris" } */
  parseReader(readerCode: string): { gate: string; direction: Direction } {
    const m = /^(.+)-(DIS|IC)$/.exec(readerCode)
    if (!m || !this.config.turnikeler.includes(m[1])) throw new Error(`Bu denetleyiciye ait olmayan okuyucu: ${readerCode}`)
    return { gate: m[1], direction: m[2] === 'DIS' ? 'giris' : 'cikis' }
  }

  barrierDirection(code: string): Direction {
    const b = this.config.bariyerler.find((x) => x.kod === code)
    if (!b) throw new Error(`Bu denetleyiciye ait olmayan bariyer: ${code}`)
    return b.yon
  }

  private describe(d: AccessDecision): string {
    const who = d.kullanici_adi ?? 'kişi tanınmıyor'
    return d.sonuc === 'izin' ? `İZİN — ${who}` : `RET — ${REASON_LABELS[d.ret_nedeni ?? ''] ?? d.ret_nedeni} (${who})`
  }

  private async decide(islem: string, body: Record<string, unknown>, gate: string, direction: Direction, label: string): Promise<ScanResult> {
    try {
      const decision = await this.central.call<AccessDecision>(islem, { olay_kimligi: randomUUID(), ...body })
      this.setOnline(true)
      const text = `${label}: ${this.describe(decision)}`
      this.log(decision.sonuc === 'izin' ? 'izin' : 'ret', text)
      if (decision.sonuc === 'izin') await this.hardware.open(gate, direction, 'sunucu_karari')
      return { outcome: decision.sonuc, message: text, decision }
    } catch (e) {
      if (e instanceof CentralUnavailableError) {
        this.setOnline(false)
        const text = `${label}: DOĞRULANAMADI — merkeze ulaşılamıyor, kapı açılmadı. (Çıkış için fiziksel acil çıkış / kulübe manuel kontrolü kullanılır.)`
        this.log('uyari', text)
        return { outcome: 'dogrulanamadi', message: text }
      }
      const text = `${label}: HATA — ${(e as Error).message}`
      this.log('hata', text)
      return { outcome: 'hata', message: text }
    }
  }

  // ------------------------------------------------------------------ olaylar
  async scanCard(readerCode: string, uid: string, eventTime?: string): Promise<ScanResult> {
    const { gate, direction } = this.parseReader(readerCode)
    const cleanUid = uid.trim().toUpperCase()
    return this.decide('kart', { okuyucu_kodu: readerCode, kart_uid: cleanUid, olay_zamani: eventTime }, gate, direction, `${readerCode} kart ${cleanUid}`)
  }

  async scanQr(readerCode: string, content: string): Promise<ScanResult> {
    const { gate, direction } = this.parseReader(readerCode)
    return this.decide('qr', { okuyucu_kodu: readerCode, qr_icerigi: content.trim() }, gate, direction, `${readerCode} mobil QR`)
  }

  async readPlate(barrierCode: string, plate: string, confidence: number | null, source: string, eventTime?: string): Promise<ScanResult> {
    const direction = this.barrierDirection(barrierCode)
    return this.decide('plaka', { bariyer_kodu: barrierCode, plaka: plate, yon: direction, guven_skoru: confidence, kaynak_cihaz: source, olay_zamani: eventTime },
      barrierCode, direction, `${barrierCode} plaka ${plate} (ANPR)`)
  }

  /** Okuyucunun ekranında gösterilecek challenge QR'yi merkezden ister. */
  async requestChallenge(readerCode: string): Promise<{ challenge_id: string; qr_icerigi: string; son_gecerlilik: string }> {
    this.parseReader(readerCode)
    const data = await this.central.call<{ challenge_id: string; qr_icerigi: string; son_gecerlilik: string }>('challenge', { okuyucu_kodu: readerCode })
    this.log('bilgi', `${readerCode} için challenge QR üretildi (geçerlilik: ${new Date(data.son_gecerlilik).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' })}).`)
    return data
  }

  // ------------------------------------------------------------------ terminal komutları
  async pollCommands(): Promise<void> {
    if (this.polling || !this.online) return
    this.polling = true
    try {
      const { komutlar } = await this.central.call<{ komutlar: GateCommand[] }>('komutlar')
      for (const cmd of komutlar) {
        await this.hardware.open(cmd.kapi_kodu, cmd.yon, 'terminal_komutu')
        this.log('izin', `Merkez açma komutu uygulandı (güvenlik terminali veya turnike QR onayı): ${cmd.kapi_kodu} ${cmd.yon === 'giris' ? 'giriş' : 'çıkış'} yönünde açıldı.`)
        await this.central.call('komut_tamam', { komut_id: cmd.komut_id })
      }
    } catch (e) {
      if (e instanceof CentralUnavailableError) this.setOnline(false)
    } finally {
      this.polling = false
    }
  }

  // ------------------------------------------------------------------ fiziksel manuel kontrol
  /**
   * Kulübedeki fiziksel düğme. Kapı yazılımdan bağımsız açılır (donanım), burada
   * yalnızca olay kaydedilir. Ziyaretçi girişi ise neden ve detay zorunludur —
   * bağlantı yokken de.
   */
  async physicalOpen(gate: string, direction: Direction, visitor?: OfflineEvent['ziyaretci']): Promise<{ ok: boolean; message: string }> {
    if (visitor) {
      if (direction !== 'giris') return { ok: false, message: 'Ziyaretçi bilgisi yalnızca girişte girilir.' }
      if (!visitor.ad?.trim() || !visitor.soyad?.trim()) return { ok: false, message: 'Ziyaretçi adı ve soyadı zorunludur.' }
      if (!visitor.gelis_nedeni || (visitor.neden_detayi ?? '').trim().length < 3) {
        return { ok: false, message: 'Ziyaretçi girişinde geliş nedeni ve en az 3 karakterlik ek detay zorunludur (bağlantı kesikken de).' }
      }
    }
    const isBarrier = this.config.bariyerler.some((b) => b.kod === gate)
    if (isBarrier && this.barrierDirection(gate) !== direction) return { ok: false, message: `${gate} yalnızca ${this.barrierDirection(gate) === 'giris' ? 'giriş' : 'çıkış'} yönündedir.` }
    this.pendingVisitor = visitor
    ;(this.hardware as GateHardware & { pressPhysicalButton?: (c: string, d: Direction) => void }).pressPhysicalButton?.(gate, direction)
    return { ok: true, message: `${gate} fiziksel düğmeyle açıldı.` }
  }

  private pendingVisitor?: OfflineEvent['ziyaretci']

  private async recordPhysicalOpen(gate: string, direction: Direction): Promise<void> {
    const event: OfflineEvent = { olay_kimligi: randomUUID(), olay_zamani: new Date().toISOString(), kapi_kodu: gate, yon: direction, cevrimdisi: !this.online, ziyaretci: this.pendingVisitor }
    this.pendingVisitor = undefined
    if (!this.hardware.supportsLocalLog) {
      this.log('uyari', `${gate} fiziksel düğmeyle açıldı. Donanım yerel kayıt desteklemediği için olay merkeze aktarılamayacak.`)
      return
    }
    this.queue.add(event)
    this.log('bilgi', `${gate} fiziksel düğmeyle açıldı${event.ziyaretci ? ` (ziyaretçi: ${event.ziyaretci.ad} ${event.ziyaretci.soyad})` : ''}. Olay yerel kuyruğa yazıldı (${this.queue.size}).`)
    this.emit('durum')
    if (this.online) void this.flushQueue()
  }

  /** Kuyruktaki olayları aktarır. Sunucu idempotenttir; başarısız olanlar kuyrukta kalır. */
  async flushQueue(): Promise<{ sent: number; failed: number }> {
    if (this.flushing || this.queue.size === 0) return { sent: 0, failed: 0 }
    this.flushing = true
    try {
      const batch = this.queue.all().slice(0, 500)
      const { sonuclar } = await this.central.call<{ sonuclar: { olay_kimligi: string; durum: string; hata: string | null }[] }>('cevrimdisi_aktar', { olaylar: batch })
      const done = new Set(sonuclar.filter((r) => r.durum === 'aktarildi' || r.durum === 'zaten_aktarildi').map((r) => r.olay_kimligi))
      const failed = sonuclar.filter((r) => r.durum === 'hata')
      // Sunucunun kalıcı olarak reddettiği (ör. eksik neden) olaylar da kuyruktan çıkar; hata loglanır.
      failed.forEach((f) => {
        done.add(f.olay_kimligi)
        this.log('hata', `Çevrimdışı olay aktarılamadı ve reddedildi: ${f.hata}`)
      })
      this.queue.remove(done)
      const sent = sonuclar.filter((r) => r.durum !== 'hata').length
      this.log('bilgi', `Çevrimdışı olaylar merkeze aktarıldı: ${sent} kayıt${failed.length ? `, ${failed.length} hata` : ''}.`)
      this.emit('durum')
      return { sent, failed: failed.length }
    } catch (e) {
      if (e instanceof CentralUnavailableError) this.setOnline(false)
      else if (e instanceof CentralRejectedError) this.log('hata', `Aktarım reddedildi: ${e.message}`)
      return { sent: 0, failed: 0 }
    } finally {
      this.flushing = false
    }
  }
}
