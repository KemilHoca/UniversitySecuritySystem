// Güvenlik terminalleri, eşleştirilmiş kulübe bilgisayarları ve kapı denetleyicileri.
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Button, Card, Input, PageHeader, Table, Td } from '../../components/ui'
import { formatDateTime, label } from '../../lib/format'
import { supabase, type Tables } from '../../lib/supabase'

type Terminal = Tables<'guvenlik_terminalleri'> & {
  terminal_kapi_yetkileri: { turnikeler: { kod: string } | null; arac_bariyerleri: { kod: string } | null }[]
}
type Device = Pick<Tables<'terminal_cihazlari'>, 'terminal_cihaz_id' | 'terminal_id' | 'cihaz_adi' | 'eslestirme_son_gecerlilik' | 'aktiflestirme_tarihi' | 'iptal_tarihi' | 'olusturma_tarihi' | 'son_kullanim_tarihi'>
type Controller = Pick<Tables<'donanim_denetleyicileri'>, 'denetleyici_id' | 'kod' | 'ad' | 'kampus_girisi' | 'anahtar_olusturma_tarihi' | 'aktif' | 'son_sinyal_zamani'>

export function TerminalsPage() {
  const { handleError } = useAuth()
  const [terminals, setTerminals] = useState<Terminal[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [controllers, setControllers] = useState<Controller[]>([])
  const [deviceName, setDeviceName] = useState<Record<string, string>>({})
  const [pairing, setPairing] = useState<{ terminal: string; code: string; until: string } | null>(null)
  const [controllerKey, setControllerKey] = useState<{ code: string; key: string } | null>(null)
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)

  const load = useCallback(async () => {
    const [t, d, c] = await Promise.all([
      supabase.from('guvenlik_terminalleri').select('*, terminal_kapi_yetkileri(turnikeler(kod), arac_bariyerleri(kod))').order('kod'),
      supabase.from('terminal_cihazlari').select('terminal_cihaz_id, terminal_id, cihaz_adi, eslestirme_son_gecerlilik, aktiflestirme_tarihi, iptal_tarihi, olusturma_tarihi, son_kullanim_tarihi').order('olusturma_tarihi', { ascending: false }),
      supabase.from('donanim_denetleyicileri').select('denetleyici_id, kod, ad, kampus_girisi, anahtar_olusturma_tarihi, aktif, son_sinyal_zamani').order('kod'),
    ])
    const err = t.error ?? d.error ?? c.error
    if (err) return setMessage({ tone: 'red', text: handleError(err) })
    setTerminals((t.data ?? []) as unknown as Terminal[])
    setDevices(d.data ?? [])
    setControllers(c.data ?? [])
  }, [handleError])

  useEffect(() => {
    void load()
  }, [load])

  async function createCode(t: Terminal) {
    setMessage(null)
    const name = (deviceName[t.terminal_id] ?? '').trim() || `${t.ad} bilgisayarı`
    const { data, error } = await supabase.rpc('terminal_eslestirme_kodu_olustur', { p_terminal_id: t.terminal_id, p_cihaz_adi: name })
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    const row = data?.[0]
    if (row) setPairing({ terminal: t.kod, code: row.eslestirme_kodu, until: row.son_gecerlilik })
    void load()
  }

  async function revoke(d: Device) {
    if (!window.confirm(`"${d.cihaz_adi}" cihazı iptal edilecek; bu bilgisayardaki açık güvenlik oturumları hemen geçersizleşir. Devam edilsin mi?`)) return
    const { error } = await supabase.rpc('terminal_cihazi_iptal', { p_terminal_cihaz_id: d.terminal_cihaz_id })
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setMessage({ tone: 'green', text: 'Cihaz iptal edildi.' })
    void load()
  }

  async function newControllerKey(c: Controller) {
    if (c.anahtar_olusturma_tarihi && !window.confirm('Yeni anahtar üretilirse eski anahtar hemen geçersiz olur (simülatör yeniden yapılandırılmalı). Devam edilsin mi?')) return
    const { data, error } = await supabase.rpc('denetleyici_anahtari_olustur', { p_denetleyici_id: c.denetleyici_id })
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setControllerKey({ code: c.kod, key: data as string })
    void load()
  }

  const deviceStatus = (d: Device) =>
    d.iptal_tarihi ? <Badge tone="gray">İptal</Badge>
      : d.aktiflestirme_tarihi ? <Badge tone="green">Eşleştirildi</Badge>
      : d.eslestirme_son_gecerlilik && new Date(d.eslestirme_son_gecerlilik) > new Date() ? <Badge tone="amber">Kod bekliyor</Badge>
      : <Badge tone="gray">Kod süresi doldu</Badge>

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Terminaller ve cihazlar" description="Güvenlik görevlisi yalnızca eşleştirilmiş kulübe bilgisayarından giriş yapabilir. Kapsamı, giriş yapılan terminal belirler." />
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {pairing && (
        <Alert tone="blue" title={`${pairing.terminal} eşleştirme kodu`}>
          <p className="my-1 font-mono text-2xl tracking-widest">{pairing.code}</p>
          Kulübe bilgisayarında <strong>/terminal-eslestir</strong> sayfasına girin. Kod tek kullanımlıktır, {formatDateTime(pairing.until)} saatine kadar geçerlidir ve tekrar gösterilmez.
          <button className="ml-2 underline" onClick={() => setPairing(null)}>Kapat</button>
        </Alert>
      )}
      {controllerKey && (
        <Alert tone="amber" title={`${controllerKey.code} anahtarı (yalnızca şimdi gösterilir)`}>
          <code className="block break-all rounded bg-white p-2 font-mono text-xs">{controllerKey.key}</code>
          Simülatörün <code>simulator/.env</code> dosyasına yazın; depoya commit etmeyin. Veritabanında yalnızca özeti saklanır.
          <button className="ml-2 underline" onClick={() => setControllerKey(null)}>Kapat</button>
        </Alert>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {terminals.map((t) => (
          <Card key={t.terminal_id} title={`${t.kod} — ${t.ad}`}>
            <p className="text-sm">Kampüs girişi: <strong>{label('kampus_girisi', t.kampus_girisi)}</strong></p>
            <p className="mt-1 text-sm">Manuel açma kapsamı: {t.terminal_kapi_yetkileri.map((y) => y.turnikeler?.kod ?? y.arac_bariyerleri?.kod).sort().join(', ')}</p>
            <div className="mt-3 flex gap-2">
              <Input aria-label="Cihaz adı" placeholder="Cihaz adı (ör. Kuzey kulübe PC-1)" value={deviceName[t.terminal_id] ?? ''} onChange={(e) => setDeviceName({ ...deviceName, [t.terminal_id]: e.target.value })} />
              <Button onClick={() => createCode(t)}>Eşleştirme kodu üret</Button>
            </div>
            <h3 className="mb-1 mt-4 text-sm font-semibold">Cihazlar</h3>
            <Table head={['Cihaz', 'Durum', 'Eşleştirme', 'Son kullanım', '']} empty={!devices.some((d) => d.terminal_id === t.terminal_id)}>
              {devices.filter((d) => d.terminal_id === t.terminal_id).map((d) => (
                <tr key={d.terminal_cihaz_id}>
                  <Td>{d.cihaz_adi}</Td>
                  <Td>{deviceStatus(d)}</Td>
                  <Td>{formatDateTime(d.aktiflestirme_tarihi)}</Td>
                  <Td>{formatDateTime(d.son_kullanim_tarihi)}</Td>
                  <Td>{!d.iptal_tarihi && <Button size="sm" variant="secondary" onClick={() => revoke(d)}>İptal et</Button>}</Td>
                </tr>
              ))}
            </Table>
          </Card>
        ))}
      </div>
      <Card title="Kapı denetleyicileri (simülatör / donanım ağ geçidi)">
        <Table head={['Kod', 'Ad', 'Giriş', 'Anahtar', 'Son sinyal', '']}>
          {controllers.map((c) => (
            <tr key={c.denetleyici_id}>
              <Td className="font-mono">{c.kod}</Td>
              <Td>{c.ad}</Td>
              <Td>{label('kampus_girisi', c.kampus_girisi)}</Td>
              <Td>{c.anahtar_olusturma_tarihi ? `Oluşturuldu: ${formatDateTime(c.anahtar_olusturma_tarihi)}` : <Badge tone="amber">Anahtar yok</Badge>}</Td>
              <Td>{formatDateTime(c.son_sinyal_zamani)}</Td>
              <Td><Button size="sm" variant="secondary" onClick={() => newControllerKey(c)}>Yeni anahtar üret</Button></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  )
}
