// Toplu kullanıcı içe aktarma: dosya → kolon eşleştirme → sunucuda önizleme/doğrulama
// → aktarma. Hatalı satırlar aktarımı bozmaz; burada düzeltilip yeniden denenebilir.
import { useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Button, Card, Input, PageHeader, Select, Table, Td } from '../../components/ui'
import { callFunction } from '../../lib/functions'
import { downloadCsv, readTable, type SheetRows } from '../../lib/sheets'

const TARGETS = [
  { key: 'eposta', label: 'E-posta', required: true },
  { key: 'ad', label: 'Ad', required: true },
  { key: 'soyad', label: 'Soyad', required: true },
  { key: 'kullanici_turu', label: 'Kullanıcı türü', required: true },
  { key: 'ogrenci_no', label: 'Öğrenci no' },
  { key: 'fakulte', label: 'Fakülte' },
  { key: 'bolum', label: 'Bölüm' },
  { key: 'sinif', label: 'Sınıf' },
  { key: 'personel_no', label: 'Personel no' },
  { key: 'personel_turu', label: 'Personel türü' },
  { key: 'birim_adi', label: 'Birim' },
  { key: 'unvan', label: 'Unvan' },
  { key: 'sicil_no', label: 'Sicil no' },
] as const
type TargetKey = (typeof TARGETS)[number]['key']
type Row = Partial<Record<TargetKey, string>> & { _id: number }

interface RowResult { satir_no: number; eposta: string; durum: 'gecerli' | 'hata' | 'olusturuldu'; hatalar: string[]; gecici_parola?: string }

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/ı|i̇/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]/g, '')
const ALIASES: Record<TargetKey, string[]> = {
  eposta: ['eposta', 'email', 'mail', 'epostaadresi'], ad: ['ad', 'adi', 'isim', 'firstname'], soyad: ['soyad', 'soyadi', 'lastname'],
  kullanici_turu: ['kullanicituru', 'tur', 'rol', 'role'], ogrenci_no: ['ogrencino', 'ogrencinumarasi', 'studentno'], fakulte: ['fakulte'], bolum: ['bolum'],
  sinif: ['sinif'], personel_no: ['personelno', 'sicilnopersonel'], personel_turu: ['personelturu'], birim_adi: ['birim', 'birimadi'], unvan: ['unvan'], sicil_no: ['sicilno', 'sicil'],
}

export function ImportPage() {
  const { handleError } = useAuth()
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [raw, setRaw] = useState<SheetRows>([])
  const [mapping, setMapping] = useState<Partial<Record<TargetKey, string>>>({})
  const [rows, setRows] = useState<Row[] | null>(null)
  const [results, setResults] = useState<Record<number, RowResult>>({})
  const [created, setCreated] = useState<{ eposta: string; parola?: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)

  async function onFile(file: File) {
    setError(null); setRows(null); setResults({}); setSummary(null)
    try {
      const table = await readTable(file)
      if (table.rows.length === 0) throw new Error('Dosyada veri satırı yok.')
      if (table.rows.length > 500) throw new Error('Tek seferde en fazla 500 satır aktarılabilir.')
      setFileName(file.name)
      setHeaders(table.headers)
      setRaw(table.rows)
      const auto: Partial<Record<TargetKey, string>> = {}
      for (const t of TARGETS) {
        const match = table.headers.find((h) => ALIASES[t.key].includes(norm(h)) || norm(h) === norm(t.key))
        if (match) auto[t.key] = match
      }
      setMapping(auto)
    } catch (e) {
      setError(handleError(e))
    }
  }

  const missingRequired = TARGETS.filter((t) => 'required' in t && t.required && !mapping[t.key])

  function applyMapping() {
    setRows(raw.map((r, i) => {
      const row: Row = { _id: i + 1 }
      for (const t of TARGETS) if (mapping[t.key]) row[t.key] = r[mapping[t.key]!] ?? ''
      return row
    }))
    setResults({})
  }

  const pending = useMemo(() => (rows ?? []).filter((r) => results[r._id]?.durum !== 'olusturuldu'), [rows, results])
  const payload = (list: Row[]) => list.map((r) => Object.fromEntries(TARGETS.map((t) => [t.key, r[t.key] ?? ''])))

  async function validate() {
    setBusy(true); setError(null)
    try {
      const res = await callFunction<{ sonuclar: RowResult[] }>('kullanici-yonet', { islem: 'onizle', satirlar: payload(pending) })
      const map = { ...results }
      res.sonuclar.forEach((r, i) => (map[pending[i]._id] = r))
      setResults(map)
    } catch (e) {
      setError(handleError(e))
    } finally {
      setBusy(false)
    }
  }

  async function runImport() {
    if (!window.confirm(`${pending.length} satır aktarılacak. Hatalı satırlar atlanır ve raporlanır. Devam edilsin mi?`)) return
    setBusy(true); setError(null)
    try {
      const res = await callFunction<{ ozet: { olusturulan: number; hatali: number }; sonuclar: RowResult[] }>('kullanici-yonet', { islem: 'ice_aktar', satirlar: payload(pending), dosya_adi: fileName })
      const map = { ...results }
      const newCreated: { eposta: string; parola?: string }[] = []
      res.sonuclar.forEach((r, i) => {
        map[pending[i]._id] = r
        if (r.durum === 'olusturuldu') newCreated.push({ eposta: r.eposta, parola: r.gecici_parola })
      })
      setResults(map)
      setCreated((c) => [...c, ...newCreated])
      setSummary(`${res.ozet.olusturulan} kullanıcı oluşturuldu, ${res.ozet.hatali} satır hatalı. İşlem denetim kaydına yazıldı.`)
    } catch (e) {
      setError(handleError(e))
    } finally {
      setBusy(false)
    }
  }

  const updateCell = (id: number, key: TargetKey, value: string) => {
    setRows((list) => list?.map((r) => (r._id === id ? { ...r, [key]: value } : r)) ?? null)
    setResults((m) => {
      const copy = { ...m }
      if (copy[id]?.durum !== 'olusturuldu') delete copy[id]
      return copy
    })
  }

  const visibleTargets = TARGETS.filter((t) => mapping[t.key])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Toplu kullanıcı içe aktarma" description="CSV veya Excel (.xlsx). Gerçek kişisel veri kullanmayın; bu bir demo ortamıdır." actions={
        <Button variant="secondary" onClick={() => downloadCsv(TARGETS.map((t) => t.key), [
          ['ornek.ogrenci@demo-kampus.test', 'Ad', 'Soyad', 'ogrenci', '2026100099', 'Mühendislik Fakültesi', 'Bilgisayar Mühendisliği', '1', '', '', '', '', ''],
          ['ornek.personel@demo-kampus.test', 'Ad', 'Soyad', 'personel', '', '', '', '', 'IDR-0999', 'idari', 'Kütüphane', '', ''],
        ], 'kullanici-sablonu.csv')}>Şablon indir</Button>
      } />
      {error && <Alert tone="red">{error}</Alert>}

      <Card title="1. Dosya">
        <input type="file" accept=".csv,.xlsx" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        {fileName && <p className="mt-2 text-sm text-slate-600">{fileName}: {raw.length} satır, {headers.length} sütun</p>}
      </Card>

      {headers.length > 0 && (
        <Card title="2. Kolon eşleştirme" actions={<Button onClick={applyMapping} disabled={missingRequired.length > 0}>Önizlemeyi oluştur</Button>}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {TARGETS.map((t) => (
              <label key={t.key} className="flex flex-col gap-1 text-sm">
                <span>{t.label} {'required' in t && t.required && <span className="text-red-700">*</span>}</span>
                <Select value={mapping[t.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [t.key]: e.target.value || undefined })}>
                  <option value="">— eşleştirme yok —</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </Select>
              </label>
            ))}
          </div>
          {missingRequired.length > 0 && <p className="mt-2 text-sm text-red-700">Zorunlu alanlar eşleştirilmeli: {missingRequired.map((t) => t.label).join(', ')}</p>}
        </Card>
      )}

      {rows && (
        <Card title="3. Önizleme ve doğrulama" actions={
          <>
            <Button variant="secondary" onClick={validate} disabled={busy || pending.length === 0}>Sunucuda doğrula</Button>
            <Button onClick={runImport} disabled={busy || pending.length === 0}>{busy ? 'İşleniyor…' : `İçe aktar (${pending.length})`}</Button>
          </>
        }>
          {summary && <div className="mb-3"><Alert tone="green">{summary}</Alert></div>}
          <p className="mb-2 text-xs text-slate-500">Hatalı satırları tabloda düzeltip yeniden doğrulayabilir veya aktarabilirsiniz. Oluşturulan satırlar tekrar gönderilmez.</p>
          <Table head={['#', 'Durum', ...visibleTargets.map((t) => t.label), 'Hatalar']}>
            {rows.map((r) => {
              const res = results[r._id]
              const editable = res?.durum !== 'olusturuldu'
              return (
                <tr key={r._id} className={res?.durum === 'hata' ? 'bg-red-50' : res?.durum === 'olusturuldu' ? 'bg-emerald-50' : undefined}>
                  <Td>{r._id}</Td>
                  <Td>{res ? <Badge tone={res.durum === 'hata' ? 'red' : 'green'}>{res.durum === 'hata' ? 'Hatalı' : res.durum === 'olusturuldu' ? 'Oluşturuldu' : 'Geçerli'}</Badge> : <Badge>Doğrulanmadı</Badge>}</Td>
                  {visibleTargets.map((t) => (
                    <Td key={t.key}>{editable ? <Input aria-label={`${r._id}. satır ${t.label}`} className="min-w-28 py-1" value={r[t.key] ?? ''} onChange={(e) => updateCell(r._id, t.key, e.target.value)} /> : r[t.key]}</Td>
                  ))}
                  <Td className="whitespace-normal text-xs text-red-800">{res?.hatalar.join(' ')}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      )}

      {created.length > 0 && (
        <Card title="Oluşturulan hesaplar" actions={
          <Button variant="secondary" onClick={() => downloadCsv(['eposta', 'gecici_parola'], created.map((c) => [c.eposta, c.parola ?? '']), 'olusturulan-hesaplar.csv')}>Geçici parolaları indir (CSV)</Button>
        }>
          <Alert tone="amber">Geçici parolalar sunucuda saklanmaz; yalnızca bu ekranda gösterilir. Sayfadan ayrılmadan indirin ve güvenli biçimde iletin.</Alert>
        </Card>
      )}
    </div>
  )
}
