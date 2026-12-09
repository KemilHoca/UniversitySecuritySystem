import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '../../components/ui'
import { LABELS, label } from '../../lib/format'
import { supabase, type Enums } from '../../lib/supabase'
import type { Barrier, Turnstile } from './useGates'

export type GateTarget = { kind: 'turnike'; gate: Turnstile } | { kind: 'bariyer'; gate: Barrier }

export function fixedDirection(target: GateTarget): Enums<'gecis_yonu'> | null {
  if (target.kind === 'bariyer' && (target.gate.islev === 'giris' || target.gate.islev === 'cikis')) return target.gate.islev
  return null
}

export function ManualOpenDialog({ target, onClose, onDone, initialPlate = '' }: { target: GateTarget | null; onClose: () => void; onDone: (msg: string) => void; initialPlate?: string }) {
  const { handleError } = useAuth()
  const [direction, setDirection] = useState<Enums<'gecis_yonu'>>('giris')
  const [reason, setReason] = useState<'' | Enums<'gelis_nedeni'>>('')
  const [detail, setDetail] = useState('')
  const [plate, setPlate] = useState(initialPlate)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!target) return
    setDirection(fixedDirection(target) ?? 'giris')
    setReason('')
    setDetail('')
    setPlate(initialPlate)
    setError(null)
  }, [target, initialPlate])

  if (!target) return null

  async function submit() {
    if (!target) return
    setBusy(true)
    setError(null)
    const { error: rpcError } = await supabase.rpc('kapi_manuel_ac', {
      p_turnike_id: target.kind === 'turnike' ? target.gate.turnike_id : undefined,
      p_bariyer_id: target.kind === 'bariyer' ? target.gate.bariyer_id : undefined,
      p_yon: direction,
      p_neden: reason || undefined,
      p_neden_detayi: detail.trim() || undefined,
      p_plaka: target.kind === 'bariyer' && plate.trim() ? plate.trim() : undefined,
    })
    setBusy(false)
    if (rpcError) return setError(handleError(rpcError))
    onDone(`${target.gate.kod} için ${label('gecis_yonu', direction).toLocaleLowerCase('tr-TR')} açma komutu gönderildi ve kaydedildi.`)
    onClose()
  }

  const fixed = fixedDirection(target)
  return (
    <Modal
      open
      title={`Manuel açma — ${target.gate.kod}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Vazgeç</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Gönderiliyor…' : 'Kapıyı aç'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Yön">
          {(id) => (
            <Select id={id} value={direction} disabled={!!fixed} onChange={(e) => setDirection(e.target.value as Enums<'gecis_yonu'>)}>
              <option value="giris">Giriş</option>
              <option value="cikis">Çıkış</option>
            </Select>
          )}
        </Field>
        {fixed && <p className="-mt-3 text-xs text-slate-500">Bu bariyer yalnızca {label('gecis_yonu', fixed).toLocaleLowerCase('tr-TR')} içindir.</p>}
        <Field label="Neden (isteğe bağlı)" hint="Ziyaretçi girişi için Ziyaretçi İşlemleri sekmesini kullanın; orada neden zorunludur.">
          {(id) => (
            <Select id={id} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
              <option value="">Belirtilmedi</option>
              {Object.entries(LABELS.gelis_nedeni).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Ek detay (isteğe bağlı)">
          {(id) => <Textarea id={id} rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={500} />}
        </Field>
        {target.kind === 'bariyer' && (
          <Field label="Plaka (farklı araçla gelen kişi için, isteğe bağlı)" hint="Bu plaka kalıcı olarak kaydedilmez; yalnızca bu geçişin kaydına işlenir.">
            {(id) => <Input id={id} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="35 ABC 123" />}
          </Field>
        )}
        {error && <Alert tone="red">{error}</Alert>}
      </div>
    </Modal>
  )
}
