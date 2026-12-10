// Güvenlik paneli. Kampüsteki toplam mevcut veya "şu an kampüste olanlar" listesi
// bilinçli olarak GÖSTERİLMEZ; açık ziyaretler yalnızca ziyaretçi çıkış işleminde aranır.
import { useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { AccessLogTable } from '../../components/AccessLogTable'
import { Alert, Spinner } from '../../components/ui'
import { label } from '../../lib/format'
import { AlertCenter } from './AlertCenter'
import { GateGrid } from './GateGrid'
import { ManualOpenDialog, type GateTarget } from './ManualOpenDialog'
import { SimulatorLauncher } from './SimulatorLauncher'
import { useGates } from './useGates'
import { VehiclePanel } from './VehiclePanel'
import { VisitorPanel } from './VisitorPanel'

const TABS = [
  { id: 'kapilar', label: 'Kapılar' },
  { id: 'kayitlar', label: 'Günlük kayıtlar' },
  { id: 'ziyaretci', label: 'Ziyaretçi işlemleri' },
  { id: 'arac', label: 'Araç / plaka' },
] as const

export function GuardDashboard() {
  const { profile } = useAuth()
  const gates = useGates()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('kapilar')
  const [target, setTarget] = useState<GateTarget | null>(null)
  const [plateForException, setPlateForException] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Güvenlik Paneli — {label('kampus_girisi', profile?.kampus_girisi)} kulübesi</h1>
          <p className="text-sm text-slate-600">Tüm kampüs kapılarını ve bugünün kayıtlarını görürsünüz; manuel açma yalnızca bu terminalin kapılarında yapılabilir.</p>
        </div>
        <AlertCenter />
      </div>
      <SimulatorLauncher />{/* DEMO: gerçek donanımda kaldırılır */}
      <div role="tablist" className="flex gap-1 border-b border-slate-300">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`-mb-px rounded-t-md border px-4 py-2 text-sm ${tab === t.id ? 'border-slate-300 border-b-white bg-white font-semibold' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {notice && <Alert tone="green">{notice}</Alert>}
      {gates.error && <Alert tone="red">{gates.error}</Alert>}
      {gates.loading ? <Spinner /> : (
        <div role="tabpanel">
          {tab === 'kapilar' && <GateGrid turnstiles={gates.turnstiles} barriers={gates.barriers} scope={gates.scope} onOpen={(t) => { setPlateForException(''); setTarget(t) }} />}
          {tab === 'kayitlar' && <div className="rounded-lg border border-slate-200 bg-white p-4"><AccessLogTable mode="guard" live /></div>}
          {tab === 'ziyaretci' && <VisitorPanel turnstiles={gates.turnstiles} barriers={gates.barriers} scope={gates.scope} />}
          {tab === 'arac' && <VehiclePanel barriers={gates.barriers} scope={gates.scope} onException={(t, plate) => { setPlateForException(plate); setTarget(t) }} />}
        </div>
      )}
      <ManualOpenDialog target={target} initialPlate={plateForException} onClose={() => setTarget(null)} onDone={(m) => { setNotice(m); void gates.reload() }} />
    </div>
  )
}
