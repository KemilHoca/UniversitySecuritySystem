// Yönetici: ziyaretçiler ve ziyaret geçmişi. Telefon ve T.C. kimlik numarası yalnızca
// burada (yönetici RLS politikasıyla) görüntülenir.
import { Fragment, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Card, Input, PageHeader, Spinner, Table, Td } from '../../components/ui'
import { formatDateTime, label } from '../../lib/format'
import { supabase, type Tables } from '../../lib/supabase'

type Visitor = Tables<'ziyaretciler'> & { ziyaretler: Tables<'ziyaretler'>[] }

export function VisitorsPage() {
  const { handleError } = useAuth()
  const [rows, setRows] = useState<Visitor[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('ziyaretciler').select('*, ziyaretler(*)').order('olusturma_tarihi', { ascending: false }).limit(500).then(({ data, error: qError }) => {
      if (qError) return setError(handleError(qError))
      setRows((data ?? []) as Visitor[])
    })
  }, [handleError])

  const visible = (rows ?? []).filter((v) => !search || `${v.ad} ${v.soyad} ${v.kurum_adi ?? ''}`.toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR')))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Ziyaretçiler" description="Kişisel veriler (telefon, T.C. kimlik no) yalnızca yöneticiye açıktır ve dışa aktarma dosyalarına eklenmez." />
      {error && <Alert tone="red">{error}</Alert>}
      <Card>
        <Input aria-label="Ara" className="mb-3 w-72" placeholder="Ad, soyad veya kurum" value={search} onChange={(e) => setSearch(e.target.value)} />
        {!rows ? <Spinner /> : (
          <Table head={['Ad Soyad', 'Kurum', 'Telefon', 'T.C. kimlik no', 'Ziyaret sayısı', 'Son ziyaret', 'Durum']} empty={visible.length === 0}>
            {visible.map((v) => {
              const visits = [...v.ziyaretler].sort((a, b) => b.giris_zamani.localeCompare(a.giris_zamani))
              return (
                <Fragment key={v.ziyaretci_id}>
                  <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(open === v.ziyaretci_id ? null : v.ziyaretci_id)}>
                    <Td>{v.ad} {v.soyad} {v.tekrarlayan && <Badge tone="blue">Düzenli</Badge>}</Td>
                    <Td>{v.kurum_adi ?? '—'}</Td>
                    <Td>{v.telefon ?? '—'}</Td>
                    <Td className="font-mono">{v.tc_kimlik_no ?? '—'}</Td>
                    <Td>{visits.length}</Td>
                    <Td>{formatDateTime(visits[0]?.giris_zamani)}</Td>
                    <Td>{visits.some((z) => !z.cikis_zamani) ? <Badge tone="amber">Açık ziyaret</Badge> : ''}</Td>
                  </tr>
                  {open === v.ziyaretci_id && (
                    <tr>
                      <td colSpan={7} className="bg-slate-50 px-6 py-3">
                        <Table head={['Giriş', 'Çıkış', 'Neden', 'Detay', 'Ziyaret edilen', 'Plaka', 'Çevrimdışı']}>
                          {visits.map((z) => (
                            <tr key={z.ziyaret_id}>
                              <Td>{formatDateTime(z.giris_zamani)}</Td>
                              <Td>{formatDateTime(z.cikis_zamani)}</Td>
                              <Td>{label('gelis_nedeni', z.gelis_nedeni)}</Td>
                              <Td className="whitespace-normal">{z.neden_detayi}</Td>
                              <Td>{[z.ziyaret_edilen_kisi, z.ziyaret_edilen_birim].filter(Boolean).join(' · ')}</Td>
                              <Td>{z.arac_plakasi ?? ''}</Td>
                              <Td>{z.cevrimdisi_kayit ? 'Evet' : ''}</Td>
                            </tr>
                          ))}
                        </Table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </Table>
        )}
      </Card>
    </div>
  )
}
