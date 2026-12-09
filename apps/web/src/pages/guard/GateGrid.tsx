// Tüm kampüs kapılarının durumu. Manuel açma düğmesi yalnızca aktif terminalin
// kapsamındaki kapılarda görünür; sunucu da kapsamı ayrıca doğrular.
import { Badge, Button } from '../../components/ui'
import { formatDateTime, formatTime, istanbulToday, label } from '../../lib/format'
import type { GateTarget } from './ManualOpenDialog'
import type { Barrier, Turnstile } from './useGates'

function connectionTone(s: string) {
  return s === 'cevrimici' ? 'green' : s === 'cevrimdisi' ? 'red' : 'gray'
}

function GateCard({ code, kind, active, connection, lastOpen, extra, inScope, onOpen }: {
  code: string; kind: string; active: boolean; connection: string; lastOpen: string | null; extra?: string; inScope: boolean; onOpen: () => void
}) {
  return (
    <div className={`flex flex-col gap-2 rounded-md border p-3 ${inScope ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50'}`}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-base font-semibold">{code}</span>
        <Badge tone={connectionTone(connection)}>{label('baglanti_durumu', connection)}</Badge>
      </div>
      <div className="text-xs text-slate-600">
        {kind}{extra ? ` · ${extra}` : ''} {!active && <Badge tone="red">Pasif</Badge>}
      </div>
      <div className="text-xs text-slate-500">Son açılma: {lastOpen && new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date(lastOpen)) === istanbulToday() ? formatTime(lastOpen) : formatDateTime(lastOpen)}</div>
      {inScope ? (
        <Button size="sm" onClick={onOpen} disabled={!active}>Manuel aç</Button>
      ) : (
        <span className="text-xs text-slate-500">Bu terminalin kapsamı dışında</span>
      )}
    </div>
  )
}

export function GateGrid({ turnstiles, barriers, scope, onOpen }: { turnstiles: Turnstile[]; barriers: Barrier[]; scope: Set<string>; onOpen: (t: GateTarget) => void }) {
  return (
    <div className="grid gap-4 2xl:grid-cols-2">
      {(['kuzey', 'guney'] as const).map((campus) => (
        <section key={campus} className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-base font-semibold">{label('kampus_girisi', campus)} girişi</h3>
          <h4 className="mb-2 text-sm font-medium text-slate-600">Yaya turnikeleri</h4>
          <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            {turnstiles.filter((t) => t.kampus_girisi === campus).map((t) => (
              <GateCard key={t.turnike_id} code={t.kod} kind="Turnike (giriş + çıkış)" active={t.aktif} connection={t.baglanti_durumu}
                lastOpen={t.son_acilma_zamani} inScope={scope.has(t.turnike_id)} onOpen={() => onOpen({ kind: 'turnike', gate: t })} />
            ))}
          </div>
          <h4 className="mb-2 text-sm font-medium text-slate-600">Araç bariyerleri</h4>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {barriers.filter((b) => b.kampus_girisi === campus).map((b) => (
              <GateCard key={b.bariyer_id} code={b.kod} kind="Bariyer" extra={label('bariyer_islevi', b.islev)} active={b.aktif} connection={b.baglanti_durumu}
                lastOpen={b.son_acilma_zamani} inScope={scope.has(b.bariyer_id)} onOpen={() => onOpen({ kind: 'bariyer', gate: b })} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
