// Şüpheli geçiş uyarıları. Uyarıyı veritabanı tetikleyicisi üretir ve özel Realtime
// Broadcast kanalına ('guvenlik:uyarilar') yayınlar; iki terminal de alır.
//  - Görsel bildirim 10 saniye sonra kendiliğinden kapanır (onay beklemez).
//  - Sesli uyarı geçici olarak susturulabilir; susturma görseli ve kayıtları etkilemez.
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui'
import { formatDateTime, label } from '../../lib/format'
import { supabase } from '../../lib/supabase'

interface AlertPayload {
  uyari_id: string
  kampus_girisi: string
  nokta_kodu: string
  gecis_turu: string
  yon: string
  olay_zamani: string
  ret_nedeni: string
  kullanici_id: string | null
  kisi_adi: string | null
  kart_uid: string | null
  deneme_sayisi: number
}

const VISIBLE_MS = 10_000
const MUTE_MS = 5 * 60_000

function beep(ctxRef: { current: AudioContext | null }) {
  try {
    const ctx = (ctxRef.current ??= new AudioContext())
    const now = ctx.currentTime
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.12, now + i * 0.3)
      gain.gain.setValueAtTime(0, now + i * 0.3 + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + i * 0.3)
      osc.stop(now + i * 0.3 + 0.2)
    }
  } catch {
    /* Tarayıcı sesi engellediyse görsel uyarı yine gösterilir. */
  }
}

export function AlertCenter() {
  const [alerts, setAlerts] = useState<(AlertPayload & { receivedAt: number })[]>([])
  const [mutedUntil, setMutedUntil] = useState(0)
  const [connected, setConnected] = useState<'baglaniyor' | 'bagli' | 'hata'>('baglaniyor')
  const mutedRef = useRef(0)
  const audio = useRef<AudioContext | null>(null)
  useEffect(() => {
    mutedRef.current = mutedUntil
  }, [mutedUntil])

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null
    ;(async () => {
      await supabase.realtime.setAuth()
      channel = supabase
        .channel('guvenlik:uyarilar', { config: { private: true } })
        .on('broadcast', { event: 'supheli_gecis' }, ({ payload }) => {
          const p = payload as AlertPayload
          setAlerts((list) => [...list.filter((a) => a.uyari_id !== p.uyari_id), { ...p, receivedAt: Date.now() }])
          if (Date.now() >= mutedRef.current) beep(audio)
          window.setTimeout(() => setAlerts((list) => list.filter((a) => a.uyari_id !== p.uyari_id)), VISIBLE_MS)
        })
        .subscribe((status) => setConnected(status === 'SUBSCRIBED' ? 'bagli' : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'hata' : 'baglaniyor'))
    })()
    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [])

  const muted = Date.now() < mutedUntil
  return (
    <>
      <div className="flex items-center gap-2 text-xs text-slate-600">
        <span>Uyarı kanalı: {connected === 'bagli' ? 'bağlı' : connected === 'hata' ? 'bağlantı hatası' : 'bağlanıyor…'}</span>
        {muted ? (
          <Button size="sm" variant="secondary" onClick={() => setMutedUntil(0)}>Sesi aç (susturuldu)</Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setMutedUntil(Date.now() + MUTE_MS)}>Sesi 5 dk sustur</Button>
        )}
      </div>
      <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[380px] max-w-[90vw] flex-col gap-2" aria-live="assertive">
        {alerts.map((a) => (
          <div key={a.uyari_id} role="alert" className="pointer-events-auto rounded-lg border-2 border-red-700 bg-white p-4 shadow-lg">
            <p className="text-sm font-bold text-red-800">Şüpheli geçiş: {a.deneme_sayisi} ardışık başarısız deneme</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-slate-500">Nokta</dt>
              <dd><strong>{label('kampus_girisi', a.kampus_girisi)}</strong> · <span className="font-mono">{a.nokta_kodu}</span> ({label('gecis_turu', a.gecis_turu)})</dd>
              <dt className="text-slate-500">Yön</dt><dd>{label('gecis_yonu', a.yon)}</dd>
              <dt className="text-slate-500">Zaman</dt><dd>{formatDateTime(a.olay_zamani)}</dd>
              <dt className="text-slate-500">Neden</dt><dd>{label('ret_nedeni', a.ret_nedeni)}</dd>
              <dt className="text-slate-500">Kart / kişi</dt>
              <dd>{a.kisi_adi ?? (a.kullanici_id ? 'Kayıtlı kullanıcı' : 'Tanınmıyor')} {a.kart_uid && <span className="font-mono text-xs">· {a.kart_uid}</span>}</dd>
            </dl>
            <p className="mt-2 text-xs text-slate-500">Bu bildirim 10 saniye sonra kapanır; olay erişim kayıtlarında kalır.</p>
          </div>
        ))}
      </div>
    </>
  )
}
