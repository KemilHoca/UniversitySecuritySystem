// Kullanıcı türüne göre değişen profil alanları (oluşturma ve düzenleme ortak).
import { Field, Input, Select } from '../../components/ui'
import { LABELS } from '../../lib/format'

export interface UserForm {
  eposta: string
  ad: string
  soyad: string
  kullanici_turu: 'ogrenci' | 'personel' | 'guvenlik' | 'yonetici'
  ogrenci_no: string
  fakulte: string
  bolum: string
  sinif: string
  personel_no: string
  personel_turu: string
  birim_adi: string
  unvan: string
  sicil_no: string
  parola: string
}

export const emptyUserForm: UserForm = {
  eposta: '', ad: '', soyad: '', kullanici_turu: 'ogrenci', ogrenci_no: '', fakulte: '', bolum: '', sinif: '',
  personel_no: '', personel_turu: 'akademik', birim_adi: '', unvan: '', sicil_no: '', parola: '',
}

/** Alt rol alanlarını sunucuya gönderilecek JSON'a çevirir. */
export function extraFields(f: UserForm): Record<string, string | null> {
  if (f.kullanici_turu === 'ogrenci') return { ogrenci_no: f.ogrenci_no, fakulte: f.fakulte, bolum: f.bolum, sinif: f.sinif || null }
  if (f.kullanici_turu === 'personel') return { personel_no: f.personel_no, personel_turu: f.personel_turu, birim_adi: f.birim_adi, unvan: f.unvan || null }
  return { sicil_no: f.sicil_no, unvan: f.unvan || null }
}

export function UserFields({ form, setForm, mode }: { form: UserForm; setForm: (f: UserForm) => void; mode: 'create' | 'edit' }) {
  const set = (k: keyof UserForm) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Field label="E-posta" required={mode === 'create'} hint={mode === 'edit' ? 'E-posta hesap kimliğidir; değiştirilemez.' : undefined}>
        {(id) => <Input id={id} type="email" value={form.eposta} onChange={set('eposta')} disabled={mode === 'edit'} required />}
      </Field>
      <Field label="Kullanıcı türü" required hint={mode === 'edit' ? 'Tür sonradan değiştirilemez (tek rol).' : 'Her kişinin yalnızca bir rolü olur.'}>
        {(id) => (
          <Select id={id} value={form.kullanici_turu} onChange={set('kullanici_turu')} disabled={mode === 'edit'}>
            {(['ogrenci', 'personel', 'guvenlik', 'yonetici'] as const).map((t) => <option key={t} value={t}>{LABELS.kullanici_turu[t]}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Ad" required>{(id) => <Input id={id} value={form.ad} onChange={set('ad')} required />}</Field>
      <Field label="Soyad" required>{(id) => <Input id={id} value={form.soyad} onChange={set('soyad')} required />}</Field>

      {form.kullanici_turu === 'ogrenci' && (
        <>
          <Field label="Öğrenci no" required>{(id) => <Input id={id} value={form.ogrenci_no} onChange={set('ogrenci_no')} inputMode="numeric" required />}</Field>
          <Field label="Sınıf">{(id) => <Input id={id} value={form.sinif} onChange={set('sinif')} inputMode="numeric" maxLength={1} />}</Field>
          <Field label="Fakülte" required>{(id) => <Input id={id} value={form.fakulte} onChange={set('fakulte')} required />}</Field>
          <Field label="Bölüm" required>{(id) => <Input id={id} value={form.bolum} onChange={set('bolum')} required />}</Field>
        </>
      )}
      {form.kullanici_turu === 'personel' && (
        <>
          <Field label="Personel no" required>{(id) => <Input id={id} value={form.personel_no} onChange={set('personel_no')} required />}</Field>
          <Field label="Personel türü" required>
            {(id) => (
              <Select id={id} value={form.personel_turu} onChange={set('personel_turu')}>
                {Object.entries(LABELS.personel_turu).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Birim" required>{(id) => <Input id={id} value={form.birim_adi} onChange={set('birim_adi')} required />}</Field>
          <Field label="Unvan">{(id) => <Input id={id} value={form.unvan} onChange={set('unvan')} />}</Field>
        </>
      )}
      {(form.kullanici_turu === 'guvenlik' || form.kullanici_turu === 'yonetici') && (
        <>
          <Field label="Sicil no" required>{(id) => <Input id={id} value={form.sicil_no} onChange={set('sicil_no')} required />}</Field>
          {form.kullanici_turu === 'yonetici' && <Field label="Unvan">{(id) => <Input id={id} value={form.unvan} onChange={set('unvan')} />}</Field>}
        </>
      )}
      {mode === 'create' && (
        <Field label="Başlangıç parolası (isteğe bağlı)" hint="Boş bırakılırsa güçlü bir geçici parola üretilir ve bir kez gösterilir.">
          {(id) => <Input id={id} type="text" autoComplete="off" value={form.parola} onChange={set('parola')} />}
        </Field>
      )}
    </div>
  )
}
