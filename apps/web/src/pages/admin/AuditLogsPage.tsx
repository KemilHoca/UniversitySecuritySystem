import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Card, Input, PageHeader, Spinner, Table, Td } from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import { supabase, type Tables } from '../../lib/supabase'

type AuditRow = Tables<'denetim_kayitlari'> & { kullanicilar: { ad: string; soyad: string } | null }

const OPERATION_LABELS: Record<string, string> = {
  kullanici_olusturuldu: 'Kullanıcı oluşturuldu', kullanici_guncellendi: 'Kullanıcı güncellendi', kullanici_pasiflestirildi: 'Kullanıcı pasife alındı',
  kullanici_ice_aktarildi: 'Toplu içe aktarma', kart_atandi: 'Kart atandı', kart_pasiflestirildi: 'Kart pasife alındı', kayip_kart_bildirildi: 'Kayıp kart bildirildi',
  arac_kaydedildi: 'Araç kaydedildi', arac_izni_verildi: 'Araç izni verildi', arac_izni_iptal_edildi: 'Araç izni iptal edildi',
  calisma_saati_guncellendi: 'Çalışma saati değişti', qr_rol_ayari_guncellendi: 'QR ayarı değişti', bariyer_guncellendi: 'Bariyer güncellendi',
  terminal_eslestirme_kodu_olusturuldu: 'Terminal eşleştirme kodu', terminal_cihazi_eslestirildi: 'Terminal cihazı eşleşti', terminal_cihazi_iptal_edildi: 'Terminal cihazı iptal',
  denetleyici_anahtari_olusturuldu: 'Denetleyici anahtarı', erisim_kayitlari_disa_aktarildi: 'Erişim kayıtları dışa aktarıldı',
  demo_verileri_yuklendi: 'Demo verisi yüklendi', demo_verileri_sifirlandi: 'Demo verisi sıfırlandı', panel_oturumu_acildi: 'Panel oturumu açıldı', parola_degistirildi: 'Parola değiştirildi',
}

export function AuditLogsPage() {
  const { handleError } = useAuth()
  const [rows, setRows] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [hideSessions, setHideSessions] = useState(true)

  const load = useCallback(async (before?: number) => {
    setLoading(true)
    let q = supabase.from('denetim_kayitlari').select('*, kullanicilar(ad, soyad)').order('sira_no', { ascending: false }).limit(200)
    if (before) q = q.lt('sira_no', before)
    if (hideSessions) q = q.neq('islem_turu', 'panel_oturumu_acildi')
    const { data, error: qError } = await q
    setLoading(false)
    if (qError) return setError(handleError(qError))
    setRows((prev) => (before ? [...prev, ...((data ?? []) as AuditRow[])] : ((data ?? []) as AuditRow[])))
  }, [hideSessions, handleError])

  useEffect(() => {
    void load()
  }, [load])

  const visible = rows.filter((r) => !filter || JSON.stringify(r).toLocaleLowerCase('tr-TR').includes(filter.toLocaleLowerCase('tr-TR')))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Denetim kayıtları" description="Yönetim faaliyetleri. Kayıtlar eklemelidir (append-only) ve değiştirilemez." />
      {error && <Alert tone="red">{error}</Alert>}
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Input aria-label="Filtre" className="w-72" placeholder="İşlem, kişi veya ayrıntı ara" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideSessions} onChange={(e) => setHideSessions(e.target.checked)} /> Oturum açılışlarını gizle</label>
        </div>
        <Table head={['Sıra', 'Zaman', 'İşlem', 'Yapan', 'Hedef', 'Ayrıntılar']} empty={!loading && visible.length === 0}>
          {visible.map((r) => (
            <tr key={r.denetim_kaydi_id}>
              <Td>{r.sira_no}</Td>
              <Td>{formatDateTime(r.islem_zamani)}</Td>
              <Td>{OPERATION_LABELS[r.islem_turu] ?? r.islem_turu}</Td>
              <Td>{r.kullanicilar ? `${r.kullanicilar.ad} ${r.kullanicilar.soyad}` : 'Sistem'}</Td>
              <Td className="text-xs">{r.hedef_tablo}{r.hedef_kayit_id && <div className="font-mono text-slate-500">{r.hedef_kayit_id.slice(0, 8)}…</div>}</Td>
              <Td className="max-w-xl whitespace-normal"><code className="break-all text-xs text-slate-700">{JSON.stringify(r.ayrintilar)}</code></Td>
            </tr>
          ))}
        </Table>
        {loading && <Spinner />}
        {!loading && rows.length > 0 && rows.length % 200 === 0 && <Button variant="secondary" className="mt-3" onClick={() => load(rows[rows.length - 1].sira_no)}>Daha eski kayıtlar</Button>}
      </Card>
    </div>
  )
}
