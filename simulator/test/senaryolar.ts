// Aşama 3 uçtan uca senaryo testleri: simülatör denetleyicisi ↔ Edge Function ↔ veritabanı.
// Gereksinim: yerel Supabase yığını çalışıyor, demo seed yüklü, `npm run kurulum:yerel` yapılmış.
// Çalıştırma: npm run senaryolar
// Not: Yerel veritabanında kayıt üretir. Temiz başlangıç: npx supabase db reset && npm run kurulum:yerel
import { execSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CentralClient } from '../src/central/CentralClient.ts'
import { Controller } from '../src/controller/Controller.ts'
import { SimulatedGateHardware } from '../src/hardware/GateHardware.ts'
import { SimulatedAnprReader } from '../src/hardware/PlateReader.ts'
import { OfflineQueue } from '../src/offline/OfflineQueue.ts'
import type { ControllerConfig } from '../src/types.ts'
// @ts-expect-error — JavaScript yardımcı modülü (tip bildirimi yok)
import { testAdminTokens } from '../../supabase/tests/functions/test-yonetici.mjs'

const simRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
process.loadEnvFile(join(simRoot, '.env'))
const supa = Object.fromEntries(
  execSync('npx -y supabase@latest status -o env', { cwd: join(simRoot, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
const API = supa.API_URL
const KEY = supa.PUBLISHABLE_KEY || supa.ANON_KEY
const PASSWORD = 'Demo.Kampus2026'
const inventory = JSON.parse(readFileSync(join(simRoot, 'config', 'envanter.json'), 'utf8')) as { denetleyiciler: ControllerConfig[] }

let passed = 0
let failed = 0
const check = (ok: boolean, name: string, detail?: unknown) => {
  if (ok) { passed++; console.log(`  ✔ ${name}`) } else { failed++; console.log(`  ✘ ${name}${detail ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- HTTP yardımcıları
async function post(path: string, body: unknown, token?: string) {
  const res = await fetch(`${API}${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body ?? {}) })
  return { status: res.status, data: await res.json().catch(() => null) as any }
}
async function get(path: string, token: string) {
  return (await fetch(`${API}${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } })).json() as Promise<any>
}
const login = async (email: string) => (await post('/auth/v1/token?grant_type=password', { email, password: PASSWORD })).data.access_token as string
const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())
/** Kuzey terminalinde açılmış bir güvenlik görevlisi oturumu (eşleştirme dahil). */
async function northGuardSession(): Promise<string> {
  const { aal2: admin } = await testAdminTokens(supa, PASSWORD)
  await post('/functions/v1/panel-oturumu', {}, admin)
  const terminals = await get('/rest/v1/guvenlik_terminalleri?select=terminal_id,kod', admin)
  const code = (await post('/rest/v1/rpc/terminal_eslestirme_kodu_olustur', { p_terminal_id: terminals.find((t: any) => t.kod === 'KUZEY_TERMINAL').terminal_id, p_cihaz_adi: 'Senaryo testi' }, admin)).data[0].eslestirme_kodu
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const pub = await crypto.subtle.exportKey('jwk', keys.publicKey)
  const device = (await post('/functions/v1/terminal-eslestir', { eslestirme_kodu: code, acik_anahtar_jwk: pub })).data.terminal_cihaz_id
  const guard = await login('guvenlik1@demo-kampus.test')
  const ts = Date.now()
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(`${claims(guard).session_id}|${device}|${ts}`))
  const r = await post('/functions/v1/panel-oturumu', { terminal_cihaz_id: device, zaman_damgasi: ts, imza: Buffer.from(sig).toString('base64url') }, guard)
  if (r.status !== 200) throw new Error(`Güvenlik paneli açılamadı: ${JSON.stringify(r.data)}`)
  return guard
}

// ---------------------------------------------------------------- denetleyiciler
const tmp = mkdtempSync(join(tmpdir(), 'uss-sim-'))
function makeController(campus: 'kuzey' | 'guney') {
  const config = inventory.denetleyiciler.find((d) => d.kampusGirisi === campus)!
  const hardware = new SimulatedGateHardware(config.turnikeler, config.bariyerler.map((b) => b.kod), 1500)
  const anpr = new SimulatedAnprReader()
  const controller = new Controller(config, new CentralClient(process.env.SIMULATOR_FUNCTIONS_URL!, config.kod, process.env[config.anahtarDegiskeni]!),
    hardware, new OfflineQueue(join(tmp, `${config.kod}.json`)), anpr)
  return { controller, hardware, anpr }
}
const north = makeController('kuzey')
const south = makeController('guney')
const gate = (h: SimulatedGateHardware, code: string) => h.status().find((g) => g.code === code)!
// İstanbul'da dünün belirli saati (UTC+3)
const yesterdayAt = (hh: number, mm = 0) => {
  const d = new Date(Date.now() + 3 * 3600_000 - 24 * 3600_000)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh - 3, mm)).toISOString()
}

try {
  north.controller.start(2000, 500)
  south.controller.start(2000, 500)
  await sleep(1500)
  check(north.controller.online && south.controller.online, 'İki denetleyici de anahtarıyla merkeze bağlanır')

  console.log('\n1) Kart ile yaya geçişi')
  let r = await north.controller.scanCard('K-T1-DIS', 'B0000004', yesterdayAt(10))
  check(r.outcome === 'izin' && gate(north.hardware, 'K-T1').state === 'acik', 'Geçerli kart, açık saat: izin ve turnike açılır', r.message)
  r = await north.controller.scanCard('K-T2-DIS', 'B0000005', yesterdayAt(10, 5))
  check(r.outcome === 'ret' && r.decision?.ret_nedeni === 'pasif_kart' && gate(north.hardware, 'K-T2').state === 'kapali', 'Kayıp (pasif) kart reddedilir, turnike açılmaz', r.message)
  r = await south.controller.scanCard('G-T1-DIS', 'ABCD9999', yesterdayAt(10, 6))
  check(r.outcome === 'ret' && r.decision?.ret_nedeni === 'bilinmeyen_kart', 'Bilinmeyen kart reddedilir ve kaydedilir', r.message)
  r = await north.controller.scanCard('K-T3-DIS', 'B0000004', yesterdayAt(23, 15))
  check(r.decision?.ret_nedeni === 'kapali_saat', 'Kapalı saatte giriş reddedilir', r.message)
  r = await north.controller.scanCard('K-T3-IC', 'B0000004', yesterdayAt(23, 20))
  check(r.outcome === 'izin' && gate(north.hardware, 'K-T3').lastDirection === 'cikis', 'Kapalı saatte çıkış serbesttir', r.message)
  r = await north.controller.scanCard('K-T1-DIS', 'B0000004', yesterdayAt(10, 30))
  check(r.outcome === 'izin', 'Anti-passback yok: aynı kart tekrar girebilir', r.message)

  console.log('\n2) Şüpheli geçiş (20 sn içinde 3 ardışık ret)')
  const uid = `ABC${Date.now().toString(16).slice(-6).toUpperCase()}`
  for (let i = 0; i < 3; i++) await south.controller.scanCard('G-T2-DIS', uid, new Date(Date.now() - (3 - i) * 2000).toISOString())
  const guard = await northGuardSession()
  const alerts = await get(`/rest/v1/supheli_gecis_uyarilari?select=*&kart_uid_snapshot=eq.${uid}`, guard)
  check(Array.isArray(alerts) && alerts.length === 1, 'Uyarı sunucu tarafında üretilir ve güvenlik terminali tarafından okunur', alerts)

  console.log('\n3) Araç / plaka (ANPR adaptör yolu)')
  r = await north.controller.readPlate('K-B1', '35 ABC 123', 94, 'TEST-ANPR', yesterdayAt(9))
  check(r.outcome === 'izin' && gate(north.hardware, 'K-B1').state === 'acik', 'İzinli araç giriş bariyerinden girer', r.message)
  r = await north.controller.readPlate('K-B1', '35DEF456', 88, 'TEST-ANPR', yesterdayAt(9, 5))
  check(r.decision?.ret_nedeni === 'arac_izni_yok', 'İzni dolmuş araç reddedilir', r.message)
  r = await south.controller.readPlate('G-B2', '35ABC123', 90, 'TEST-ANPR', yesterdayAt(23, 40))
  check(r.outcome === 'izin', 'Çıkış bariyerinden kapalı saatte çıkış serbest', r.message)

  console.log('\n4) Terminalden manuel açma komutu')
  const turnstiles = await get('/rest/v1/turnikeler?select=turnike_id,kod', guard)
  const before = gate(north.hardware, 'K-T4').lastOpenedAt
  const open = await post('/rest/v1/rpc/kapi_manuel_ac', { p_turnike_id: turnstiles.find((t: any) => t.kod === 'K-T4').turnike_id, p_yon: 'giris', p_neden: 'gorevli_teknik', p_neden_detayi: 'Senaryo testi' }, guard)
  await sleep(1500)
  check(open.status === 200 && gate(north.hardware, 'K-T4').lastOpenedAt !== before && gate(north.hardware, 'K-T4').openedBy === 'terminal_komutu', 'Kuzey denetleyicisi terminal komutunu çekip K-T4\'ü açar', open.data)

  console.log('\n5) QR — Akış 1: mobil QR → okuyucu')
  const student = await login('ogrenci1@demo-kampus.test')
  const qr = (await post('/rest/v1/rpc/qr_kodu_olustur', {}, student)).data[0]
  check(/^USS1:[0-9a-f]{48}$/.test(qr.belirtec), 'Mobil QR yalnızca rastgele belirteç içerir (kişisel veri yok)', qr.belirtec)
  r = await north.controller.scanQr('K-T2-DIS', qr.belirtec)
  const openHours = r.decision?.ret_nedeni !== 'kapali_saat'
  check(r.decision?.sonuc === 'izin' || r.decision?.ret_nedeni === 'kapali_saat', `Geçerli QR doğrulanır${openHours ? ' ve turnike açılır' : ' (şu an kapalı saat: saat kuralı uygulandı)'}`, r.message)
  r = await north.controller.scanQr('K-T2-DIS', qr.belirtec)
  check(r.decision?.ret_nedeni === 'qr_tekrar_kullanim', 'Aynı QR ikinci kez kullanılamaz (replay)', r.message)
  r = await north.controller.scanQr('K-T2-DIS', 'USS1:DEMO-SURESI-DOLMUS')
  check(r.decision?.ret_nedeni === 'qr_suresi_doldu', 'Süresi dolmuş QR reddedilir', r.message)

  console.log('\n6) QR — Akış 2: okuyucu challenge QR → mobil')
  const challenge = await south.controller.requestChallenge('G-T3-DIS')
  check(challenge.qr_icerigi.startsWith('USSC1:'), 'Okuyucu kısa ömürlü challenge QR gösterir')
  const answer = await post('/rest/v1/rpc/qr_challenge_yanitla', { p_qr_icerigi: challenge.qr_icerigi }, student)
  await sleep(1200)
  if (answer.data?.sonuc === 'izin') check(gate(south.hardware, 'G-T3').openedBy === 'sunucu_karari' || gate(south.hardware, 'G-T3').openedBy === 'terminal_komutu', 'Mobil yanıt doğrulanır; okuyucu açma komutunu alıp turnikeyi açar', answer.data)
  else check(answer.data?.ret_nedeni === 'kapali_saat', 'Mobil yanıt doğrulanır (kapalı saatte saat kuralı uygulanır)', answer.data)
  const replay = await post('/rest/v1/rpc/qr_challenge_yanitla', { p_qr_icerigi: challenge.qr_icerigi }, student)
  check(replay.data?.ret_nedeni === 'qr_tekrar_kullanim', 'Challenge QR tekrar kullanılamaz', replay.data)

  console.log('\n7) Bağlantı kesintisi ve fiziksel manuel kontrol')
  north.controller.setNetworkDown(true)
  r = await north.controller.scanCard('K-T1-DIS', 'B0000004')
  check(r.outcome === 'dogrulanamadi' && !north.controller.online, 'Bağlantı yokken kart doğrulanamaz ve OTOMATİK ONAYLANMAZ', r.message)
  const closedBefore = gate(north.hardware, 'K-T2').lastOpenedAt
  r = await north.controller.scanQr('K-T2-DIS', 'USS1:herhangi')
  check(r.outcome === 'dogrulanamadi' && gate(north.hardware, 'K-T2').lastOpenedAt === closedBefore, 'Bağlantı yokken QR doğrulaması da durur, kapı açılmaz', r.message)
  let p = await north.controller.physicalOpen('K-T1', 'giris')
  check(p.ok && gate(north.hardware, 'K-T1').openedBy === 'fiziksel_dugme', 'Fiziksel düğme bağlantıdan bağımsız kapıyı açar', p.message)
  p = await north.controller.physicalOpen('K-T2', 'giris', { ad: 'Çevrim', soyad: 'Dışı', gelis_nedeni: 'teslimat', neden_detayi: '' })
  check(!p.ok, 'Bağlantı kesikken de ziyaretçi girişi neden detayı olmadan yapılamaz', p.message)
  p = await north.controller.physicalOpen('K-T2', 'giris', { ad: 'Çevrim', soyad: 'Dışı', gelis_nedeni: 'teslimat', neden_detayi: 'Kargo teslimi', ziyaret_edilen_birim: 'Kantin' })
  check(p.ok, 'Ziyaretçi girişi nedeni ile fiziksel düğmeyle yapılır', p.message)
  p = await north.controller.physicalOpen('K-B2', 'giris')
  check(!p.ok, 'Çıkış bariyeri fiziksel düğmede de ters yönde kullanılamaz', p.message)
  await sleep(200)
  check(north.controller.queue.size === 2, 'Çevrimdışı olaylar yerel kuyrukta (2)', north.controller.queue.size)
  const queued = north.controller.queue.all()

  north.controller.setNetworkDown(false)
  for (let i = 0; i < 20 && north.controller.queue.size > 0; i++) await sleep(300)
  check(north.controller.online && north.controller.queue.size === 0, 'Bağlantı gelince kuyruk otomatik aktarılır')
  const ids = queued.map((e) => e.olay_kimligi).join(',')
  const synced = await get(`/rest/v1/erisim_kayitlari?select=olay_kimligi,olay_zamani,kaynak,cevrimdisi,ziyaret_id&olay_kimligi=in.(${ids})`, guard)
  check(synced.length === 2 && synced.every((s: any) => s.cevrimdisi && s.kaynak === 'fiziksel_manuel'), 'Olaylar merkezde "fiziksel manuel / çevrimdışı" olarak kaydedilir', synced)
  check(synced.every((s: any) => Math.abs(Date.parse(s.olay_zamani) - Date.parse(queued.find((q) => q.olay_kimligi === s.olay_kimligi)!.olay_zamani)) < 1000), 'Gerçek olay zamanı korunur (aktarım zamanı değil)')
  check(synced.some((s: any) => s.ziyaret_id), 'Çevrimdışı ziyaretçi girişi ziyaret oturumu olarak oluşur')
  // Aynı olayları tekrar aktar: idempotent
  for (const e of queued) north.controller.queue.add(e)
  const again = await north.controller.flushQueue()
  const recount = await get(`/rest/v1/erisim_kayitlari?select=olay_kimligi&olay_kimligi=in.(${ids})`, guard)
  check(again.failed === 0 && recount.length === 2, 'Tekrar aktarım idempotenttir; yeni kayıt oluşmaz, eski kayıt ezilmez', { again, count: recount.length })

  p = await north.controller.physicalOpen('K-T3', 'cikis')
  await sleep(1500)
  const online = await get(`/rest/v1/erisim_kayitlari?select=cevrimdisi,kaynak&kaynak=eq.fiziksel_manuel&order=sira_no.desc&limit=1`, guard)
  check(online[0]?.cevrimdisi === false, 'Bağlantı varken basılan fiziksel düğme olayı hemen kaydedilir ve çevrimdışı işaretlenmez', online)
} catch (e) {
  failed++
  console.error('Senaryo çalıştırılamadı:', e)
} finally {
  north.controller.stop(); south.controller.stop(); north.hardware.dispose(); south.hardware.dispose()
}

console.log(`\nSonuç: ${passed} geçti, ${failed} başarısız`)
process.exit(failed ? 1 : 0)
