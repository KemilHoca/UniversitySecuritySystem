// Yönetici: tüm tarihsel erişim kayıtları ve dışa aktarma. Kayıtlar salt okunurdur.
// Dışa aktarma sunucuda denetim kaydına yazılır; ziyaretçi telefon / T.C. kimlik
// numarası dışa aktarma verisine hiç dahil edilmez.
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { AccessLogTable } from '../../components/AccessLogTable'
import { Alert, Button, Card, Field, Input, PageHeader, Select } from '../../components/ui'
import { addDays, formatDateTime, istanbulDayStartIso, istanbulToday, label } from '../../lib/format'
import { downloadCsv, downloadXlsx } from '../../lib/sheets'
import { supabase, type Tables } from '../../lib/supabase'

const EXPORT_HEADERS = ['Sıra', 'Zaman (İstanbul)', 'Geçiş türü', 'Yön', 'Sonuç', 'Ret nedeni', 'Kaynak', 'Kampüs girişi', 'Nokta', 'Kişi', 'Kişi türü', 'Kart UID', 'Plaka', 'İşlem yapan', 'Terminal', 'Manuel neden', 'Neden detayı', 'İstisna', 'Çevrimdışı', 'Kayıt özeti']

export function AccessLogsPage() {
  const { handleError } = useAuth()
  const today = istanbulToday()
  const [from, setFrom] = useState(addDays(today, -7))
  const [to, setTo] = useState(today)
  const [periods, setPeriods] = useState<Tables<'demo_donemleri'>[]>([])
  const [periodId, setPeriodId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)

  useEffect(() => {
    supabase.from('demo_donemleri').select('*').order('donem_no', { ascending: false }).then(({ data }) => setPeriods(data ?? []))
  }, [])

  const start = istanbulDayStartIso(from)
  const end = istanbulDayStartIso(addDays(to, 1))

  async function exportData(format: 'csv' | 'xlsx') {
    setBusy(true)
    setMessage(null)
    const { data, error } = await supabase.rpc('erisim_kayitlarini_disa_aktar', { p_baslangic: start, p_bitis: end, p_bicim: format, p_donem_id: periodId || undefined })
    setBusy(false)
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    const rows = (data ?? []).map((r) => [
      r.sira_no, formatDateTime(r.olay_zamani), label('gecis_turu', r.gecis_turu), label('gecis_yonu', r.yon), label('erisim_sonucu', r.sonuc),
      r.ret_nedeni ? label('ret_nedeni', r.ret_nedeni) : '', label('erisim_kaynagi', r.kaynak), label('kampus_girisi', r.kampus_girisi), r.nokta_kodu,
      r.kisi_adi, r.kisi_turu ? label('kullanici_turu', r.kisi_turu) : '', r.kart_uid, r.plaka, r.islem_yapan, r.terminal_kodu,
      r.manuel_neden ? label('gelis_nedeni', r.manuel_neden) : '', r.manuel_neden_detayi, r.istisna, r.cevrimdisi, r.kayit_ozeti,
    ])
    const fileName = `erisim-kayitlari_${from}_${to}.${format}`
    if (format === 'csv') downloadCsv(EXPORT_HEADERS, rows, fileName)
    else await downloadXlsx(EXPORT_HEADERS, rows, fileName)
    setMessage({ tone: 'green', text: `${rows.length} kayıt dışa aktarıldı. İşlem denetim kaydına yazıldı.` })
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Erişim kayıtları" description="Kayıtlar değiştirilemez; düzenleme, silme veya not ekleme yapılamaz." />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Başlangıç tarihi">{(id) => <Input id={id} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="Bitiş tarihi">{(id) => <Input id={id} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}</Field>
          <Field label="Demo dönemi">
            {(id) => (
              <Select id={id} value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
                {periods.map((p) => <option key={p.donem_id} value={p.bitis_zamani ? p.donem_id : ''}>{p.donem_no}. dönem {p.bitis_zamani ? `(kapandı ${formatDateTime(p.bitis_zamani)})` : '(aktif)'}</option>)}
              </Select>
            )}
          </Field>
          <Button variant="secondary" onClick={() => exportData('csv')} disabled={busy}>CSV dışa aktar</Button>
          <Button variant="secondary" onClick={() => exportData('xlsx')} disabled={busy}>Excel dışa aktar</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Dışa aktarılan dosyada ziyaretçi telefon ve T.C. kimlik numarası bulunmaz.</p>
        {message && <div className="mt-3"><Alert tone={message.tone}>{message.text}</Alert></div>}
      </Card>
      <Card>
        <AccessLogTable mode="admin" filters={{ start, end, periodId: periodId || undefined }} />
      </Card>
    </div>
  )
}
