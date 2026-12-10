// DEMO: Gerçek kulübede bu kart bulunmaz. Kampüste donanım olmadığı için kapı
// denetleyicisi simülatörü kulübe bilgisayarında (127.0.0.1) çalışır. Web sayfası
// bilgisayarda program başlatamaz; "Başlat" bağlantısı, o bilgisayarda bir kez
// kurulmuş "kampus-simulator://" bağlantı türünü açar (tarayıcı onay ister) ve Windows
// simülatörü başlatır. Panel yalnızca /api/saglik ile çalışıp çalışmadığını sorar.
// Gerçek donanım geldiğinde bu dosya ve GuardDashboard'daki tek satır kaldırılır.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Badge } from '../../components/ui'

const SIMULATOR_URL = 'http://127.0.0.1:5181'
const PROTOCOL_URL = 'kampus-simulator://baslat'
const SETUP_COMMAND = 'npm --prefix simulator run protokol:kur'

type Status = 'kontrol' | 'calisiyor' | 'kapali' | 'baslatiliyor'

async function isRunning(): Promise<boolean> {
  try {
    const res = await fetch(`${SIMULATOR_URL}/api/saglik`, { cache: 'no-store', signal: AbortSignal.timeout(1500) })
    return res.ok && ((await res.json()) as { calisiyor?: boolean }).calisiyor === true
  } catch {
    return false
  }
}

const buttonClass = 'inline-flex items-center justify-center rounded-md px-2.5 py-1 text-sm font-medium'

export function SimulatorLauncher() {
  const [status, setStatus] = useState<Status>('kontrol')
  const [hint, setHint] = useState(false)
  const pollRef = useRef<number | null>(null)

  const stopPolling = () => {
    if (pollRef.current !== null) window.clearInterval(pollRef.current)
    pollRef.current = null
  }

  const check = useCallback(async () => {
    const running = await isRunning()
    setStatus((prev) => (running ? 'calisiyor' : prev === 'baslatiliyor' ? prev : 'kapali'))
    return running
  }, [])

  useEffect(() => {
    void check()
    return stopPolling
  }, [check])

  function startPolling() {
    stopPolling()
    setStatus('baslatiliyor')
    setHint(false)
    const startedAt = Date.now()
    pollRef.current = window.setInterval(async () => {
      if (await isRunning()) {
        stopPolling()
        setStatus('calisiyor')
      } else if (Date.now() - startedAt > 40_000) {
        stopPolling()
        setStatus('kapali')
        setHint(true)
      }
    }, 1500)
  }

  const label: Record<Status, string> = {
    kontrol: 'Kontrol ediliyor…',
    calisiyor: 'Bu bilgisayarda çalışıyor',
    kapali: 'Bu bilgisayarda çalışmıyor',
    baslatiliyor: 'Başlatılıyor… (tarayıcı onay isterse "Aç" deyin)',
  }

  return (
    <section aria-label="Demo kapı simülatörü" className="rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="amber">Demo</Badge>
        <span className="font-medium">Kapı simülatörü</span>
        <span className={status === 'calisiyor' ? 'text-emerald-800' : 'text-slate-600'} role="status">{label[status]}</span>
        <div className="ml-auto flex gap-2">
          {status === 'calisiyor' ? (
            <a href={SIMULATOR_URL} target="_blank" rel="noopener noreferrer" className={`${buttonClass} bg-blue-700 text-white hover:bg-blue-800`}>
              Simülatörü aç
            </a>
          ) : (
            <a href={PROTOCOL_URL} onClick={startPolling} aria-disabled={status === 'baslatiliyor'}
              className={`${buttonClass} bg-amber-600 text-white hover:bg-amber-700 ${status === 'baslatiliyor' ? 'pointer-events-none opacity-60' : ''}`}>
              Simülatörü başlat
            </a>
          )}
          <button type="button" onClick={() => void check()} className={`${buttonClass} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
            Yenile
          </button>
        </div>
      </div>
      {hint && (
        <p className="mt-2 text-slate-700">
          Simülatör başlamadı. Bu bilgisayarda başlatma bağlantısı bir kez kurulmalıdır (depo klasöründe):{' '}
          <code className="rounded bg-white px-1 font-mono">{SETUP_COMMAND}</code>. Bulut simülatörü kurulmamışsa önce{' '}
          <code className="rounded bg-white px-1 font-mono">npm --prefix simulator run kurulum:bulut -- --onay</code>.
        </p>
      )}
    </section>
  )
}
