import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Badge, Button, Card, PageHeader } from '../../components/ui'
import { formatDateTime, istanbulDayStartIso, istanbulToday, label } from '../../lib/format'
import { supabase, type Tables } from '../../lib/supabase'

interface Counts { users: number; activeCards: number; todayRejected: number; openGatesOffline: number }

export function AdminHome() {
  const { handleError } = useAuth()
  const [counts, setCounts] = useState<Counts | null>(null)
  const [alerts, setAlerts] = useState<Tables<'supheli_gecis_uyarilari'>[]>([])
  const [chain, setChain] = useState<{ erisim: string; denetim: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const start = istanbulDayStartIso(istanbulToday())
      const [u, c, r, t, b, a] = await Promise.all([
        supabase.from('kullanicilar').select('*', { count: 'exact', head: true }).eq('aktif', true),
        supabase.from('kartlar').select('*', { count: 'exact', head: true }).eq('durum', 'aktif'),
        supabase.from('erisim_kayitlari').select('*', { count: 'exact', head: true }).eq('sonuc', 'ret').gte('olay_zamani', start),
        supabase.from('turnikeler').select('*', { count: 'exact', head: true }).neq('baglanti_durumu', 'cevrimici'),
        supabase.from('arac_bariyerleri').select('*', { count: 'exact', head: true }).neq('baglanti_durumu', 'cevrimici'),
        supabase.from('supheli_gecis_uyarilari').select('*').order('olusturma_zamani', { ascending: false }).limit(5),
      ])
      const err = u.error ?? c.error ?? r.error ?? t.error ?? b.error ?? a.error
      if (err) return setError(handleError(err))
      setCounts({ users: u.count ?? 0, activeCards: c.count ?? 0, todayRejected: r.count ?? 0, openGatesOffline: (t.count ?? 0) + (b.count ?? 0) })
      setAlerts(a.data ?? [])
    })()
  }, [handleError])

  async function verifyChains() {
    const [e, d] = await Promise.all([
      supabase.rpc('kayit_zinciri_raporu', { p_tablo: 'erisim_kayitlari' }),
      supabase.rpc('kayit_zinciri_raporu', { p_tablo: 'denetim_kayitlari' }),
    ])
    if (e.error || d.error) return setError(handleError(e.error ?? d.error))
    const describe = (rows: { sira_no: number; sorun: string }[] | null) => (rows?.length ? `Bozuk: sıra ${rows[0].sira_no} — ${rows[0].sorun}` : 'Sağlam')
    setChain({ erisim: describe(e.data), denetim: describe(d.data) })
  }

  const stat = (title: string, value?: number) => (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm text-slate-600">{title}</p>
      <p className="mt-1 text-2xl font-semibold">{value ?? '—'}</p>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Yönetici Paneli" description="Yönetici hesabı turnike veya bariyer açamaz; manuel açma yalnızca güvenlik terminallerindedir." />
      {error && <Alert tone="red">{error}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('Aktif kullanıcı', counts?.users)}
        {stat('Aktif kart', counts?.activeCards)}
        {stat('Bugün reddedilen geçiş', counts?.todayRejected)}
        {stat('Çevrimiçi olmayan kapı', counts?.openGatesOffline)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Son şüpheli geçiş uyarıları" actions={<Link to="/yonetim/erisim-kayitlari"><Button size="sm" variant="secondary">Tüm kayıtlar</Button></Link>}>
          {alerts.length === 0 ? <p className="text-sm text-slate-500">Uyarı yok.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {alerts.map((a) => (
                <li key={a.uyari_id} className="py-2">
                  {formatDateTime(a.olusturma_zamani)} · {a.deneme_sayisi} ardışık ret · {a.kart_uid_snapshot ? <span className="font-mono">{a.kart_uid_snapshot}</span> : 'kayıtlı kullanıcı'}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Kayıt bütünlüğü (hash zinciri)" actions={<Button size="sm" variant="secondary" onClick={verifyChains}>Doğrula</Button>}>
          <p className="text-sm text-slate-600">Erişim ve denetim kayıtları değiştirilemez. Zincir doğrulaması, veritabanı sahibi düzeyinde yapılmış bir değişikliği tespit etmeye yarar.</p>
          {chain && (
            <div className="mt-3 flex flex-col gap-1 text-sm">
              <span>Erişim kayıtları: <Badge tone={chain.erisim === 'Sağlam' ? 'green' : 'red'}>{chain.erisim}</Badge></span>
              <span>Denetim kayıtları: <Badge tone={chain.denetim === 'Sağlam' ? 'green' : 'red'}>{chain.denetim}</Badge></span>
            </div>
          )}
        </Card>
      </div>
      <p className="text-xs text-slate-500">Saatler {label('kampus_girisi', 'kuzey')} ve {label('kampus_girisi', 'guney')} için Europe/Istanbul saat dilimiyle gösterilir.</p>
    </div>
  )
}
