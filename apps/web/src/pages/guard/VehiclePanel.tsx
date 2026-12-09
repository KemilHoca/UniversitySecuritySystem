// Manuel plaka girişi ile araç kontrolü. Plaka tanıma (ANPR) cihazı varsayılmaz.
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, Select } from '../../components/ui'
import { label } from '../../lib/format'
import { supabase, type Functions } from '../../lib/supabase'
import { fixedDirection, type GateTarget } from './ManualOpenDialog'
import type { Barrier } from './useGates'

type Decision = Functions['guvenlik_plaka_kontrol']['Returns']

export function VehiclePanel({ barriers, scope, onException }: { barriers: Barrier[]; scope: Set<string>; onException: (t: GateTarget, plate: string) => void }) {
  const { handleError } = useAuth()
  const own = barriers.filter((b) => scope.has(b.bariyer_id))
  const [barrierId, setBarrierId] = useState('')
  const [plate, setPlate] = useState('')
  const [direction, setDirection] = useState<'giris' | 'cikis'>('giris')
  const [result, setResult] = useState<(Decision & { plaka: string }) | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const barrier = own.find((b) => b.bariyer_id === barrierId)
  const fixed = barrier ? fixedDirection({ kind: 'bariyer', gate: barrier }) : null

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!barrier) return
    setBusy(true)
    setError(null)
    setResult(null)
    const { data, error: rpcError } = await supabase.rpc('guvenlik_plaka_kontrol', { p_bariyer_id: barrier.bariyer_id, p_plaka: plate, p_yon: fixed ?? direction })
    setBusy(false)
    if (rpcError) return setError(handleError(rpcError))
    setResult({ ...(data as Decision), plaka: plate })
  }

  return (
    <Card title="Araç / plaka kontrolü">
      <form className="grid max-w-3xl grid-cols-1 gap-3 md:grid-cols-4" onSubmit={onSubmit}>
        <Field label="Bariyer" required>
          {(id) => (
            <Select id={id} value={barrierId} onChange={(e) => setBarrierId(e.target.value)} required>
              <option value="">Seçin…</option>
              {own.map((b) => <option key={b.bariyer_id} value={b.bariyer_id}>{b.kod} — {label('bariyer_islevi', b.islev)}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Yön">
          {(id) => (
            <Select id={id} value={fixed ?? direction} disabled={!!fixed} onChange={(e) => setDirection(e.target.value as 'giris' | 'cikis')}>
              <option value="giris">Giriş</option>
              <option value="cikis">Çıkış</option>
            </Select>
          )}
        </Field>
        <Field label="Plaka" required>
          {(id) => <Input id={id} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="35 ABC 123" required />}
        </Field>
        <div className="flex items-end"><Button type="submit" disabled={busy || !barrier}>{busy ? 'Kontrol ediliyor…' : 'Kontrol et'}</Button></div>
      </form>
      <p className="mt-2 text-xs text-slate-500">Plaka manuel girilir; kontrol sonucu erişim kayıtlarına işlenir. İzin çıkarsa bariyere açma komutu gönderilir.</p>
      {error && <div className="mt-3"><Alert tone="red">{error}</Alert></div>}
      {result && (
        <div className="mt-3">
          {result.sonuc === 'izin' ? (
            <Alert tone="green" title="Geçiş izni verildi">{result.kullanici_adi ?? 'Araç'} — bariyer açma komutu gönderildi.</Alert>
          ) : (
            <Alert tone="red" title={`Reddedildi: ${label('ret_nedeni', result.ret_nedeni)}`}>
              <p>{result.kullanici_adi ? `Araç sahibi: ${result.kullanici_adi}` : 'Plaka sistemde kayıtlı değil.'}</p>
              {barrier && (
                <Button className="mt-2" variant="danger" size="sm" onClick={() => onException({ kind: 'bariyer', gate: barrier }, result.plaka)}>
                  İstisnai olarak aç (neden ile)
                </Button>
              )}
            </Alert>
          )}
        </div>
      )}
    </Card>
  )
}
