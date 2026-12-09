import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Button, Input, Modal, PageHeader, Select, Spinner, Table, Td } from '../../components/ui'
import { formatDate, label, LABELS } from '../../lib/format'
import { callFunction } from '../../lib/functions'
import { supabase, type Tables } from '../../lib/supabase'
import { emptyUserForm, extraFields, UserFields, type UserForm } from './UserFields'

type UserRow = Tables<'kullanicilar'> & { kartlar: { kart_uid: string; durum: string }[] }

export function UsersPage() {
  const { handleError } = useAuth()
  const [rows, setRows] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [type, setType] = useState('')
  const [active, setActive] = useState('aktif')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<UserForm>(emptyUserForm)
  const [busy, setBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ email: string; password: string | null } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('kullanicilar').select('*, kartlar(kart_uid, durum)').order('soyad').order('ad').limit(500)
    if (type) q = q.eq('kullanici_turu', type as Tables<'kullanicilar'>['kullanici_turu'])
    if (active) q = q.eq('aktif', active === 'aktif')
    const s = search.trim()
    if (s) q = q.or(`ad.ilike.%${s.replace(/[%,()]/g, '')}%,soyad.ilike.%${s.replace(/[%,()]/g, '')}%,eposta.ilike.%${s.replace(/[%,()]/g, '')}%`)
    const { data, error: qError } = await q
    setLoading(false)
    if (qError) return setError(handleError(qError))
    setError(null)
    setRows((data ?? []) as UserRow[])
  }, [type, active, search, handleError])

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 250)
    return () => window.clearTimeout(t)
  }, [load])

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setCreateError(null)
    try {
      const result = await callFunction<{ kullanici_id: string; gecici_parola: string | null }>('kullanici-yonet', {
        islem: 'olustur',
        kullanici: { eposta: form.eposta, ad: form.ad, soyad: form.soyad, kullanici_turu: form.kullanici_turu, ...extraFields(form), parola: form.parola || undefined },
      })
      setCreated({ email: form.eposta, password: result.gecici_parola })
      setCreating(false)
      setForm(emptyUserForm)
      void load()
    } catch (err) {
      setCreateError(handleError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Kullanıcılar"
        description="Hesaplar silinmez; ayrılan kullanıcı pasife alınır (kart iptal, araç izinleri sonlanır, oturumlar kapanır)."
        actions={<Button onClick={() => { setCreating(true); setCreateError(null) }}>Yeni kullanıcı</Button>}
      />
      {created && (
        <Alert tone="green" title="Kullanıcı oluşturuldu">
          {created.email}
          {created.password && <> — geçici parola: <code className="rounded bg-white px-1 font-mono">{created.password}</code> (yalnızca şimdi gösterilir; kullanıcıya güvenli biçimde iletin)</>}
          <button className="ml-2 underline" onClick={() => setCreated(null)}>Kapat</button>
        </Alert>
      )}
      <div className="flex flex-wrap gap-3">
        <Select aria-label="Tür" className="w-44" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Tüm türler</option>
          {(['ogrenci', 'personel', 'guvenlik', 'yonetici'] as const).map((t) => <option key={t} value={t}>{LABELS.kullanici_turu[t]}</option>)}
        </Select>
        <Select aria-label="Durum" className="w-36" value={active} onChange={(e) => setActive(e.target.value)}>
          <option value="aktif">Aktif</option>
          <option value="pasif">Pasif</option>
          <option value="">Tümü</option>
        </Select>
        <Input aria-label="Ara" className="w-72" placeholder="Ad, soyad veya e-posta" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <Alert tone="red">{error}</Alert>}
      {loading ? <Spinner /> : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <Table head={['Ad Soyad', 'E-posta', 'Tür', 'Durum', 'Aktif kart', 'Oluşturma']} empty={rows.length === 0}>
            {rows.map((u) => (
              <tr key={u.kullanici_id}>
                <Td><Link className="text-blue-700 underline" to={`/yonetim/kullanicilar/${u.kullanici_id}`}>{u.ad} {u.soyad}</Link></Td>
                <Td>{u.eposta}</Td>
                <Td>{label('kullanici_turu', u.kullanici_turu)}</Td>
                <Td><Badge tone={u.aktif ? 'green' : 'gray'}>{u.aktif ? 'Aktif' : 'Pasif'}</Badge></Td>
                <Td className="font-mono">{u.kartlar.find((k) => k.durum === 'aktif')?.kart_uid ?? '—'}</Td>
                <Td>{formatDate(u.olusturma_tarihi)}</Td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      <Modal open={creating} title="Yeni kullanıcı" onClose={() => setCreating(false)} wide
        footer={<><Button variant="secondary" onClick={() => setCreating(false)}>Vazgeç</Button><Button type="submit" form="yeni-kullanici" disabled={busy}>{busy ? 'Oluşturuluyor…' : 'Oluştur'}</Button></>}>
        <form id="yeni-kullanici" onSubmit={onCreate} className="flex flex-col gap-3">
          <UserFields form={form} setForm={setForm} mode="create" />
          {createError && <Alert tone="red">{createError}</Alert>}
        </form>
      </Modal>
    </div>
  )
}
