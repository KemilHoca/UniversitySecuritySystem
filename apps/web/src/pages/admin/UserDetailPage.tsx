import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Button, Card, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td } from '../../components/ui'
import { formatDateTime, isoToLocalInput, label, LABELS, localInputToIso } from '../../lib/format'
import { supabase, type Enums, type Tables } from '../../lib/supabase'
import { emptyUserForm, extraFields, UserFields, type UserForm } from './UserFields'

type Detail = Tables<'kullanicilar'> & {
  ogrenciler: Tables<'ogrenciler'> | null
  personeller: Tables<'personeller'> | null
  guvenlikler: Tables<'guvenlikler'> | null
  yoneticiler: Tables<'yoneticiler'> | null
  kartlar: Tables<'kartlar'>[]
  araclar: (Tables<'araclar'> & { arac_izinleri: Tables<'arac_izinleri'>[] }) | null
}

function toForm(d: Detail): UserForm {
  return {
    ...emptyUserForm,
    eposta: d.eposta, ad: d.ad, soyad: d.soyad, kullanici_turu: d.kullanici_turu,
    ogrenci_no: d.ogrenciler?.ogrenci_no ?? '', fakulte: d.ogrenciler?.fakulte ?? '', bolum: d.ogrenciler?.bolum ?? '', sinif: d.ogrenciler?.sinif?.toString() ?? '',
    personel_no: d.personeller?.personel_no ?? '', personel_turu: d.personeller?.personel_turu ?? 'akademik', birim_adi: d.personeller?.birim_adi ?? '',
    unvan: d.personeller?.unvan ?? d.yoneticiler?.unvan ?? '', sicil_no: d.guvenlikler?.sicil_no ?? d.yoneticiler?.sicil_no ?? '',
  }
}

export function UserDetailPage() {
  const { id = '' } = useParams()
  const { handleError } = useAuth()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [form, setForm] = useState<UserForm>(emptyUserForm)
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)
  const [newUid, setNewUid] = useState('')
  const [oldStatus, setOldStatus] = useState<Enums<'kart_durumu'>>('degistirildi')
  const [plate, setPlate] = useState({ plaka: '', marka_model: '', renk: '' })
  const [permit, setPermit] = useState({ start: '', end: '' })
  const [deactivating, setDeactivating] = useState(false)
  const [deactivateReason, setDeactivateReason] = useState('')

  const ok = (text: string) => setMessage({ tone: 'green', text })
  const fail = (err: unknown) => setMessage({ tone: 'red', text: handleError(err) })

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('kullanicilar')
      .select('*, ogrenciler(*), personeller(*), guvenlikler(*), yoneticiler(*), kartlar(*), araclar(*, arac_izinleri(*))')
      .eq('kullanici_id', id)
      .maybeSingle()
    if (error) return fail(error)
    const d = data as unknown as Detail | null
    setDetail(d)
    if (d) {
      setForm(toForm(d))
      setPlate({ plaka: d.araclar?.plaka ?? '', marka_model: d.araclar?.marka_model ?? '', renk: d.araclar?.renk ?? '' })
    }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load()
  }, [load])

  if (!detail) return <Spinner />

  const rpc = async (fn: () => PromiseLike<{ error: unknown }>, success: string) => {
    setMessage(null)
    const { error } = await fn()
    if (error) return fail(error)
    ok(success)
    void load()
  }

  const saveProfile = (e: FormEvent) => {
    e.preventDefault()
    void rpc(() => supabase.rpc('kullanici_guncelle', { p_kullanici_id: id, p_ad: form.ad, p_soyad: form.soyad, p_ek: extraFields(form) }), 'Profil güncellendi.')
  }
  const assignCard = (e: FormEvent) => {
    e.preventDefault()
    void rpc(() => supabase.rpc('kart_ata', { p_kullanici_id: id, p_kart_uid: newUid.trim().toUpperCase(), p_eski_kart_durumu: oldStatus }), 'Yeni kart atandı; varsa eski aktif kart pasife alındı.').then(() => setNewUid(''))
  }
  const deactivateCard = (cardId: string, status: Enums<'kart_durumu'>) =>
    rpc(() => supabase.rpc('kart_pasiflestir', { p_kart_id: cardId, p_durum: status, p_aciklama: 'Yönetici panelinden' }), 'Kart pasife alındı.')
  const saveVehicle = (e: FormEvent) => {
    e.preventDefault()
    void rpc(() => supabase.rpc('arac_kaydet', { p_kullanici_id: id, p_plaka: plate.plaka, p_marka_model: plate.marka_model || undefined, p_renk: plate.renk || undefined }), 'Araç kaydedildi (kişi başına tek kalıcı plaka).')
  }
  const addPermit = (e: FormEvent) => {
    e.preventDefault()
    if (!detail.araclar) return
    void rpc(() => supabase.rpc('arac_izni_ver', { p_arac_id: detail.araclar!.arac_id, p_baslangic: localInputToIso(permit.start), p_bitis: localInputToIso(permit.end) }), 'Araç izni tanımlandı.')
  }
  const cancelPermit = (permitId: string) => {
    const reason = window.prompt('İptal nedeni:')
    if (reason) void rpc(() => supabase.rpc('arac_izni_iptal', { p_arac_izni_id: permitId, p_neden: reason }), 'İzin iptal edildi.')
  }
  const deactivateUser = () =>
    rpc(() => supabase.rpc('kullanici_pasiflestir', { p_kullanici_id: id, p_aciklama: deactivateReason }), 'Kullanıcı pasife alındı.').then(() => setDeactivating(false))

  const now = Date.now()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`${detail.ad} ${detail.soyad}`}
        description={`${detail.eposta} · ${label('kullanici_turu', detail.kullanici_turu)}`}
        actions={
          <>
            <Link to="/yonetim/kullanicilar"><Button variant="secondary">← Kullanıcılar</Button></Link>
            {detail.aktif && <Button variant="danger" onClick={() => setDeactivating(true)}>Pasife al</Button>}
          </>
        }
      />
      {!detail.aktif && <Alert tone="amber">Bu kullanıcı {formatDateTime(detail.pasif_tarihi)} tarihinde pasife alındı. Geçmiş kayıtları korunur.</Alert>}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Profil">
          <form onSubmit={saveProfile} className="flex flex-col gap-3">
            <UserFields form={form} setForm={setForm} mode="edit" />
            <div><Button type="submit" disabled={!detail.aktif}>Kaydet</Button></div>
          </form>
        </Card>

        <Card title="Kartlar" >
          <p className="mb-2 text-xs text-slate-500">Bir kullanıcının aynı anda en fazla bir aktif kartı olabilir (veritabanı kısıtı). Pasif kartlar ve geçmişleri silinmez.</p>
          <Table head={['Kart UID', 'Durum', 'Veriliş', 'Pasif tarihi', '']} empty={detail.kartlar.length === 0}>
            {[...detail.kartlar].sort((a, b) => b.verilis_tarihi.localeCompare(a.verilis_tarihi)).map((k) => (
              <tr key={k.kart_id}>
                <Td className="font-mono">{k.kart_uid}</Td>
                <Td><Badge tone={k.durum === 'aktif' ? 'green' : 'gray'}>{label('kart_durumu', k.durum)}</Badge></Td>
                <Td>{formatDateTime(k.verilis_tarihi)}</Td>
                <Td>{formatDateTime(k.pasif_tarihi)}</Td>
                <Td>
                  {k.durum === 'aktif' && (
                    <Select aria-label="Kartı pasife al" className="w-40" value="" onChange={(e) => e.target.value && deactivateCard(k.kart_id, e.target.value as Enums<'kart_durumu'>)}>
                      <option value="">Pasife al…</option>
                      <option value="kayip">Kayıp</option>
                      <option value="hasarli">Hasarlı</option>
                      <option value="iptal">İptal</option>
                    </Select>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
          {detail.aktif && (
            <form onSubmit={assignCard} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <Field label="Yeni kart UID" hint="8–20 onaltılık karakter">{(fid) => <Input id={fid} value={newUid} onChange={(e) => setNewUid(e.target.value.toUpperCase())} className="font-mono" required />}</Field>
              <Field label="Eski aktif kart">
                {(fid) => (
                  <Select id={fid} value={oldStatus} onChange={(e) => setOldStatus(e.target.value as Enums<'kart_durumu'>)}>
                    {(['degistirildi', 'kayip', 'hasarli', 'iptal'] as const).map((s) => <option key={s} value={s}>{LABELS.kart_durumu[s]}</option>)}
                  </Select>
                )}
              </Field>
              <div className="flex items-end"><Button type="submit">Kart ata</Button></div>
            </form>
          )}
        </Card>

        <Card title="Araç ve araç izinleri">
          <form onSubmit={saveVehicle} className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Field label="Kalıcı plaka" required>{(fid) => <Input id={fid} value={plate.plaka} onChange={(e) => setPlate({ ...plate, plaka: e.target.value.toUpperCase() })} required />}</Field>
            <Field label="Marka / model">{(fid) => <Input id={fid} value={plate.marka_model} onChange={(e) => setPlate({ ...plate, marka_model: e.target.value })} />}</Field>
            <Field label="Renk">{(fid) => <Input id={fid} value={plate.renk} onChange={(e) => setPlate({ ...plate, renk: e.target.value })} />}</Field>
            <div className="flex items-end"><Button type="submit" disabled={!detail.aktif}>{detail.araclar ? 'Güncelle' : 'Araç ekle'}</Button></div>
          </form>
          <p className="mt-1 text-xs text-slate-500">Kişi başına tek kalıcı plaka tutulur. Farklı araçla gelişler güvenlik tarafından o geçişe özel istisna olarak işlenir.</p>
          {detail.araclar && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-semibold">İzinler</h3>
              <Table head={['Başlangıç', 'Bitiş', 'Durum', '']} empty={detail.araclar.arac_izinleri.length === 0}>
                {detail.araclar.arac_izinleri.map((p) => {
                  const state = p.iptal_zamani ? 'İptal' : new Date(p.bitis_zamani).getTime() < now ? 'Süresi doldu' : new Date(p.baslangic_zamani).getTime() > now ? 'Başlamadı' : 'Geçerli'
                  return (
                    <tr key={p.arac_izni_id}>
                      <Td>{formatDateTime(p.baslangic_zamani)}</Td>
                      <Td>{formatDateTime(p.bitis_zamani)}</Td>
                      <Td><Badge tone={state === 'Geçerli' ? 'green' : 'gray'}>{state}</Badge>{p.iptal_nedeni && <span className="ml-1 text-xs text-slate-500">{p.iptal_nedeni}</span>}</Td>
                      <Td>{!p.iptal_zamani && new Date(p.bitis_zamani).getTime() > now && <Button size="sm" variant="secondary" onClick={() => cancelPermit(p.arac_izni_id)}>İptal et</Button>}</Td>
                    </tr>
                  )
                })}
              </Table>
              {detail.aktif && (
                <form onSubmit={addPermit} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Field label="Başlangıç" required>{(fid) => <Input id={fid} type="datetime-local" value={permit.start} onChange={(e) => setPermit({ ...permit, start: e.target.value })} required />}</Field>
                  <Field label="Bitiş" required>{(fid) => <Input id={fid} type="datetime-local" value={permit.end} onChange={(e) => setPermit({ ...permit, end: e.target.value })} required />}</Field>
                  <div className="flex items-end gap-2">
                    <Button type="submit">İzin ver</Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      const s = new Date(); const e2 = new Date(); e2.setMonth(e2.getMonth() + 6)
                      setPermit({ start: isoToLocalInput(s.toISOString()), end: isoToLocalInput(e2.toISOString()) })
                    }}>6 ay</Button>
                  </div>
                </form>
              )}
            </>
          )}
        </Card>
      </div>

      <Modal open={deactivating} title="Kullanıcıyı pasife al" onClose={() => setDeactivating(false)}
        footer={<><Button variant="secondary" onClick={() => setDeactivating(false)}>Vazgeç</Button><Button variant="danger" disabled={deactivateReason.trim().length < 3} onClick={deactivateUser}>Pasife al</Button></>}>
        <div className="flex flex-col gap-3 text-sm">
          <p>Bu işlem: hesabı pasife alır, aktif kartı iptal eder, araç izinlerini sonlandırır ve kullanıcının tüm oturumlarını kapatır. Geçmiş erişim kayıtları korunur. Hesap silinmez.</p>
          <Field label="Açıklama" required>{(fid) => <Input id={fid} value={deactivateReason} onChange={(e) => setDeactivateReason(e.target.value)} />}</Field>
        </div>
      </Modal>
    </div>
  )
}
