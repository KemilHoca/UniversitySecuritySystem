// Çalışma saatleri, QR rol ayarları ve araç bariyerleri. Değişiklikler denetim kaydına yazılır.
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Card, Input, PageHeader, Select, Table, Td } from '../../components/ui'
import { GUNLER, label, LABELS } from '../../lib/format'
import { supabase, type Enums, type Tables } from '../../lib/supabase'

export function SettingsPage() {
  const { handleError } = useAuth()
  const [hours, setHours] = useState<Tables<'calisma_saatleri'>[]>([])
  const [qr, setQr] = useState<Tables<'qr_rol_ayarlari'>[]>([])
  const [barriers, setBarriers] = useState<Tables<'arac_bariyerleri'>[]>([])
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)

  const load = useCallback(async () => {
    const [h, q, b] = await Promise.all([
      supabase.from('calisma_saatleri').select('*').order('gun'),
      supabase.from('qr_rol_ayarlari').select('*'),
      supabase.from('arac_bariyerleri').select('*').order('kampus_girisi').order('sira_no'),
    ])
    const err = h.error ?? q.error ?? b.error
    if (err) return setMessage({ tone: 'red', text: handleError(err) })
    setHours(h.data ?? [])
    setQr((q.data ?? []).sort((a, c) => ['ogrenci', 'personel', 'guvenlik', 'yonetici'].indexOf(a.kullanici_turu) - ['ogrenci', 'personel', 'guvenlik', 'yonetici'].indexOf(c.kullanici_turu)))
    setBarriers(b.data ?? [])
  }, [handleError])

  useEffect(() => {
    void load()
  }, [load])

  const done = async (error: unknown, text: string) => {
    if (error) setMessage({ tone: 'red', text: handleError(error) })
    else setMessage({ tone: 'green', text })
    void load()
  }

  const saveHour = async (h: Tables<'calisma_saatleri'>) => {
    const { error } = await supabase.rpc('calisma_saati_guncelle', { p_gun: h.gun, p_acilis: h.acilis_saati.slice(0, 5), p_kapanis: h.kapanis_saati.slice(0, 5), p_acik: h.acik })
    await done(error, `${GUNLER[h.gun]} çalışma saati kaydedildi.`)
  }
  const setHour = (gun: number, patch: Partial<Tables<'calisma_saatleri'>>) => setHours((list) => list.map((h) => (h.gun === gun ? { ...h, ...patch } : h)))

  const toggleQr = async (t: Enums<'kullanici_turu'>, value: boolean) => {
    const { error } = await supabase.rpc('qr_rol_ayari_guncelle', { p_kullanici_turu: t, p_qr_aktif: value })
    await done(error, `QR ayarı güncellendi: ${label('kullanici_turu', t)} → ${value ? 'açık' : 'kapalı'}.`)
  }

  const saveBarrier = async (b: Tables<'arac_bariyerleri'>) => {
    const { error } = await supabase.rpc('bariyer_guncelle', { p_bariyer_id: b.bariyer_id, p_islev: b.islev, p_aciklama: b.aciklama ?? '', p_aktif: b.aktif })
    await done(error, `${b.kod} güncellendi.`)
  }
  const setBarrier = (id: string, patch: Partial<Tables<'arac_bariyerleri'>>) => setBarriers((list) => list.map((b) => (b.bariyer_id === id ? { ...b, ...patch } : b)))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Ayarlar" description="Tüm değişiklikler denetim kayıtlarına yazılır ve karar motoruna anında yansır." />
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Kampüs çalışma saatleri (yaya ve araç)">
          <p className="mb-2 text-xs text-slate-500">Kapalı saatlerde normal giriş reddedilir; çıkış her zaman serbesttir. Saatler Europe/Istanbul.</p>
          <Table head={['Gün', 'Açık', 'Açılış', 'Kapanış', '']}>
            {hours.map((h) => (
              <tr key={h.gun}>
                <Td>{GUNLER[h.gun]}</Td>
                <Td><input type="checkbox" aria-label={`${GUNLER[h.gun]} açık`} checked={h.acik} onChange={(e) => setHour(h.gun, { acik: e.target.checked })} /></Td>
                <Td><Input type="time" aria-label="Açılış" className="w-32" value={h.acilis_saati.slice(0, 5)} onChange={(e) => setHour(h.gun, { acilis_saati: e.target.value })} /></Td>
                <Td><Input type="time" aria-label="Kapanış" className="w-32" value={h.kapanis_saati.slice(0, 5)} onChange={(e) => setHour(h.gun, { kapanis_saati: e.target.value })} /></Td>
                <Td><Button size="sm" variant="secondary" onClick={() => saveHour(h)}>Kaydet</Button></Td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="QR ile geçiş (kullanıcı türüne göre)">
          <Table head={['Kullanıcı türü', 'QR geçişi']}>
            {qr.map((q) => (
              <tr key={q.kullanici_turu}>
                <Td>{label('kullanici_turu', q.kullanici_turu)}</Td>
                <Td>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={q.qr_aktif} onChange={(e) => toggleQr(q.kullanici_turu, e.target.checked)} />
                    {q.qr_aktif ? 'Açık' : 'Kapalı'}
                  </label>
                </Td>
              </tr>
            ))}
          </Table>
          <p className="mt-2 text-xs text-slate-500">Ayar hem QR üretiminde hem de turnikedeki doğrulamada sunucu tarafından uygulanır.</p>
        </Card>

        <Card title="Araç bariyerleri" className="xl:col-span-2">
          <p className="mb-2 text-xs text-slate-500">Bariyerler tek yönlüdür; ters yöndeki geçiş kaydı veritabanında reddedilir.</p>
          <Table head={['Kod', 'Giriş', 'İşlev', 'Açıklama', 'Aktif', '']}>
            {barriers.map((b) => (
              <tr key={b.bariyer_id}>
                <Td className="font-mono">{b.kod}</Td>
                <Td>{label('kampus_girisi', b.kampus_girisi)}</Td>
                <Td>
                  <Select aria-label="İşlev" className="w-36" value={b.islev} onChange={(e) => setBarrier(b.bariyer_id, { islev: e.target.value as Enums<'bariyer_islevi'> })}>
                    {Object.entries(LABELS.bariyer_islevi).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </Td>
                <Td><Input aria-label="Açıklama" value={b.aciklama ?? ''} onChange={(e) => setBarrier(b.bariyer_id, { aciklama: e.target.value })} /></Td>
                <Td><input type="checkbox" aria-label="Aktif" checked={b.aktif} onChange={(e) => setBarrier(b.bariyer_id, { aktif: e.target.checked })} /></Td>
                <Td><Button size="sm" variant="secondary" onClick={() => saveBarrier(b)}>Kaydet</Button></Td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </div>
  )
}
