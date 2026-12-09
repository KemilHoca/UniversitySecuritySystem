// Ziyaretçi giriş / çıkış işlemleri. Güvenlik görevlisi ziyaretçinin telefon veya
// T.C. kimlik numarasını GÖREMEZ (sunucu bu alanları hiç döndürmez); girişte isteğe
// bağlı olarak yazabilir. Geliş nedeni ve ek detay zorunludur (sunucu da zorlar).
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, Select, Table, Td, Textarea } from '../../components/ui'
import { formatTime, LABELS, label } from '../../lib/format'
import { supabase, type Enums, type Functions, type Tables } from '../../lib/supabase'
import type { Barrier, Turnstile } from './useGates'

type FoundVisitor = Functions['ziyaretci_ara']['Returns'][number]
type OpenVisit = Functions['acik_ziyaretleri_ara']['Returns'][number]

function GateSelect({ id, value, onChange, turnstiles, barriers, scope, direction, allowNone }: {
  id: string; value: string; onChange: (v: string) => void; turnstiles: Turnstile[]; barriers: Barrier[]; scope: Set<string>; direction: 'giris' | 'cikis'; allowNone?: boolean
}) {
  const own = turnstiles.filter((t) => scope.has(t.turnike_id))
  const ownBarriers = barriers.filter((b) => scope.has(b.bariyer_id) && (b.islev === direction || b.islev === 'cift_yonlu' || b.islev === 'bilinmiyor'))
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {allowNone && <option value="">Kapı açma (yalnızca geçici kart verilecek)</option>}
      {!allowNone && <option value="">Kapı seçin…</option>}
      {own.map((t) => <option key={t.turnike_id} value={`t:${t.turnike_id}`}>{t.kod} (turnike)</option>)}
      {ownBarriers.map((b) => <option key={b.bariyer_id} value={`b:${b.bariyer_id}`}>{b.kod} (araç bariyeri)</option>)}
    </Select>
  )
}

const gateArgs = (v: string) => ({
  p_turnike_id: v.startsWith('t:') ? v.slice(2) : undefined,
  p_bariyer_id: v.startsWith('b:') ? v.slice(2) : undefined,
})

export function VisitorPanel({ turnstiles, barriers, scope }: { turnstiles: Turnstile[]; barriers: Barrier[]; scope: Set<string> }) {
  const { profile, handleError } = useAuth()
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)

  // --- Giriş
  const [search, setSearch] = useState('')
  const [found, setFound] = useState<FoundVisitor[]>([])
  const [selected, setSelected] = useState<FoundVisitor | null>(null)
  const [form, setForm] = useState({ ad: '', soyad: '', kurum: '', telefon: '', tc: '', tekrarlayan: false })
  const [reason, setReason] = useState<'' | Enums<'gelis_nedeni'>>('')
  const [detail, setDetail] = useState('')
  const [person, setPerson] = useState('')
  const [unit, setUnit] = useState('')
  const [cardId, setCardId] = useState('')
  const [plate, setPlate] = useState('')
  const [entryGate, setEntryGate] = useState('')
  const [cards, setCards] = useState<Tables<'ziyaretci_kartlari'>[]>([])
  const [busy, setBusy] = useState(false)

  // --- Çıkış
  const [exitSearch, setExitSearch] = useState('')
  const [openVisits, setOpenVisits] = useState<OpenVisit[]>([])
  const [exitGate, setExitGate] = useState<Record<string, string>>({})

  useEffect(() => {
    supabase.from('ziyaretci_kartlari').select('*').eq('aktif', true).order('etiket').then(({ data }) => setCards(data ?? []))
  }, [])

  useEffect(() => {
    const t = window.setTimeout(async () => {
      if (search.trim().length < 2) return setFound([])
      const { data, error } = await supabase.rpc('ziyaretci_ara', { p_arama: search })
      if (error) return setMessage({ tone: 'red', text: handleError(error) })
      setFound(data ?? [])
    }, 300)
    return () => window.clearTimeout(t)
  }, [search, handleError])

  async function loadOpenVisits() {
    const { data, error } = await supabase.rpc('acik_ziyaretleri_ara', { p_arama: exitSearch.trim() || undefined })
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setOpenVisits(data ?? [])
  }

  function resetEntry() {
    setSelected(null); setSearch(''); setFound([])
    setForm({ ad: '', soyad: '', kurum: '', telefon: '', tc: '', tekrarlayan: false })
    setReason(''); setDetail(''); setPerson(''); setUnit(''); setCardId(''); setPlate(''); setEntryGate('')
  }

  async function submitEntry(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    if (!reason || detail.trim().length < 3) return setMessage({ tone: 'red', text: 'Geliş nedeni ve en az 3 karakterlik ek detay zorunludur.' })
    if (!person.trim() && !unit.trim()) return setMessage({ tone: 'red', text: 'Ziyaret edilen kişi veya birim yazılmalıdır.' })
    if (!entryGate && !cardId) return setMessage({ tone: 'red', text: 'Bir kapı seçin veya geçici ziyaretçi kartı verin.' })
    setBusy(true)
    const { error } = await supabase.rpc('ziyaretci_giris_kaydet', {
      p_gelis_nedeni: reason,
      p_neden_detayi: detail.trim(),
      p_ziyaret_edilen_kisi: person.trim() || undefined,
      p_ziyaret_edilen_birim: unit.trim() || undefined,
      p_ziyaretci_id: selected?.ziyaretci_id,
      p_ad: selected ? undefined : form.ad.trim(),
      p_soyad: selected ? undefined : form.soyad.trim(),
      p_telefon: selected ? undefined : form.telefon.trim() || undefined,
      p_tc_kimlik_no: selected ? undefined : form.tc.trim() || undefined,
      p_kurum_adi: selected ? undefined : form.kurum.trim() || undefined,
      p_tekrarlayan: selected ? undefined : form.tekrarlayan,
      p_ziyaretci_karti_id: cardId || undefined,
      p_arac_plakasi: plate.trim() || undefined,
      ...gateArgs(entryGate),
    })
    setBusy(false)
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setMessage({ tone: 'green', text: 'Ziyaretçi girişi kaydedildi' + (entryGate ? ' ve kapı açma komutu gönderildi.' : '.') })
    resetEntry()
  }

  async function exit(visit: OpenVisit) {
    const gate = exitGate[visit.ziyaret_id]
    if (!gate) return setMessage({ tone: 'red', text: 'Çıkış için kapı seçin.' })
    const { error } = await supabase.rpc('ziyaretci_cikis_kaydet', { p_ziyaret_id: visit.ziyaret_id, ...gateArgs(gate) })
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setMessage({ tone: 'green', text: `${visit.ad} ${visit.soyad} için çıkış kaydedildi.` })
    void loadOpenVisits()
  }

  const ownCards = cards.filter((c) => c.kampus_girisi === profile?.kampus_girisi)

  return (
    <div className="flex flex-col gap-4">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Ziyaretçi girişi">
          <form className="flex flex-col gap-3" onSubmit={submitEntry}>
            {selected ? (
              <Alert tone="blue">
                Tekrar gelen ziyaretçi: <strong>{selected.ad} {selected.soyad}</strong> {selected.kurum_adi && `(${selected.kurum_adi})`}. Yeni bir ziyaret oturumu açılacak.{' '}
                <button type="button" className="underline" onClick={() => setSelected(null)}>Değiştir</button>
              </Alert>
            ) : (
              <>
                <Field label="Kayıtlı ziyaretçi ara (tekrar gelenler)">
                  {(id) => <Input id={id} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ad, soyad veya kurum" />}
                </Field>
                {found.length > 0 && (
                  <ul className="max-h-40 overflow-y-auto rounded border border-slate-200 text-sm">
                    {found.map((v) => (
                      <li key={v.ziyaretci_id}>
                        <button type="button" className="w-full px-3 py-1.5 text-left hover:bg-slate-100" onClick={() => setSelected(v)}>
                          {v.ad} {v.soyad} {v.kurum_adi && <span className="text-slate-500">· {v.kurum_adi}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-slate-500">Bulunamazsa yeni ziyaretçi bilgilerini girin:</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Ad" required>{(id) => <Input id={id} value={form.ad} onChange={(e) => setForm({ ...form, ad: e.target.value })} required />}</Field>
                  <Field label="Soyad" required>{(id) => <Input id={id} value={form.soyad} onChange={(e) => setForm({ ...form, soyad: e.target.value })} required />}</Field>
                  <Field label="Kurum / şirket">{(id) => <Input id={id} value={form.kurum} onChange={(e) => setForm({ ...form, kurum: e.target.value })} />}</Field>
                  <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.tekrarlayan} onChange={(e) => setForm({ ...form, tekrarlayan: e.target.checked })} /> Düzenli gelen ziyaretçi</label>
                  <Field label="Telefon (gerekirse)" hint="Kaydedildikten sonra yalnızca yönetici görebilir.">
                    {(id) => <Input id={id} value={form.telefon} onChange={(e) => setForm({ ...form, telefon: e.target.value })} inputMode="tel" />}
                  </Field>
                  <Field label="T.C. kimlik no (gerekirse)" hint="Zorunlu değildir. Yalnızca yönetici görebilir.">
                    {(id) => <Input id={id} value={form.tc} onChange={(e) => setForm({ ...form, tc: e.target.value.replace(/\D/g, '') })} maxLength={11} inputMode="numeric" />}
                  </Field>
                </div>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Geliş nedeni" required>
                {(id) => (
                  <Select id={id} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} required>
                    <option value="">Seçin…</option>
                    {Object.entries(LABELS.gelis_nedeni).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Ziyaret edilen kişi">{(id) => <Input id={id} value={person} onChange={(e) => setPerson(e.target.value)} />}</Field>
            </div>
            <Field label="Ek detay" required>{(id) => <Textarea id={id} rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} required minLength={3} maxLength={500} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ziyaret edilen birim">{(id) => <Input id={id} value={unit} onChange={(e) => setUnit(e.target.value)} />}</Field>
              <Field label="Araç plakası (varsa)">{(id) => <Input id={id} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} />}</Field>
              <Field label="Geçici ziyaretçi kartı">
                {(id) => (
                  <Select id={id} value={cardId} onChange={(e) => setCardId(e.target.value)}>
                    <option value="">Kart verilmeyecek</option>
                    {ownCards.map((c) => <option key={c.ziyaretci_karti_id} value={c.ziyaretci_karti_id}>{c.etiket}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Giriş kapısı">
                {(id) => <GateSelect id={id} value={entryGate} onChange={setEntryGate} turnstiles={turnstiles} barriers={barriers} scope={scope} direction="giris" allowNone />}
              </Field>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Girişi kaydet'}</Button>
              <Button variant="secondary" onClick={resetEntry}>Temizle</Button>
            </div>
          </form>
        </Card>

        <Card title="Ziyaretçi çıkışı" actions={<Button size="sm" variant="secondary" onClick={loadOpenVisits}>Açık ziyaretleri getir</Button>}>
          <div className="mb-3 flex gap-2">
            <Input aria-label="Açık ziyaret ara" placeholder="Ad, kart etiketi veya plaka" value={exitSearch} onChange={(e) => setExitSearch(e.target.value)} />
            <Button variant="secondary" onClick={loadOpenVisits}>Ara</Button>
          </div>
          <p className="mb-2 text-xs text-slate-500">Açık ziyaret oturumları yalnızca çıkış işlemi için listelenir.</p>
          <Table head={['Ziyaretçi', 'Neden', 'Ziyaret edilen', 'Giriş', 'Kart', 'Çıkış kapısı', '']} empty={openVisits.length === 0}>
            {openVisits.map((v) => (
              <tr key={v.ziyaret_id}>
                <Td>{v.ad} {v.soyad}{v.kurum_adi && <div className="text-xs text-slate-500">{v.kurum_adi}</div>}</Td>
                <Td className="whitespace-normal">{label('gelis_nedeni', v.gelis_nedeni)}<div className="text-xs text-slate-500">{v.neden_detayi}</div></Td>
                <Td>{v.ziyaret_edilen_kisi ?? v.ziyaret_edilen_birim}</Td>
                <Td>{formatTime(v.giris_zamani)}</Td>
                <Td>{v.ziyaretci_karti_etiketi ?? '—'}</Td>
                <Td>
                  <GateSelect id={`cikis-${v.ziyaret_id}`} value={exitGate[v.ziyaret_id] ?? ''} onChange={(g) => setExitGate({ ...exitGate, [v.ziyaret_id]: g })}
                    turnstiles={turnstiles} barriers={barriers} scope={scope} direction="cikis" />
                </Td>
                <Td><Button size="sm" onClick={() => exit(v)}>Çıkış yap</Button></Td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  )
}
