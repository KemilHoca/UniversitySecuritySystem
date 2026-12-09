// Erişim kayıtları tablosu. Güvenlik görevlisi için sunucu tarih aralığını
// her durumda "bugün" ile sınırlar; yönetici tüm geçmişi görür.
// Kayıtlar üzerinde düzenleme / silme / not ekleme aksiyonu yoktur (değiştirilemez).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { formatDateTime, formatTime, label } from '../lib/format'
import { supabase, type Functions } from '../lib/supabase'
import { Alert, Badge, Button, Input, Select, Spinner, Table, Td } from './ui'

export type AccessLogRow = Functions['erisim_kayitlarini_listele']['Returns'][number]

export interface AccessLogFilters {
  start?: string
  end?: string
  onlyRejected: boolean
  campus: '' | 'kuzey' | 'guney'
  search: string
  periodId?: string
}

const PAGE = 200

export function AccessLogTable({ mode, filters: external, live = false }: { mode: 'guard' | 'admin'; filters?: Partial<AccessLogFilters>; live?: boolean }) {
  const { handleError } = useAuth()
  const [onlyRejected, setOnlyRejected] = useState(false)
  const [campus, setCampus] = useState<'' | 'kuzey' | 'guney'>('')
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<AccessLogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const debounce = useRef<number | undefined>(undefined)

  const load = useCallback(async (before?: number) => {
    setLoading(true)
    const { data, error: rpcError } = await supabase.rpc('erisim_kayitlarini_listele', {
      p_baslangic: mode === 'admin' ? external?.start : undefined,
      p_bitis: mode === 'admin' ? external?.end : undefined,
      p_sadece_ret: onlyRejected,
      p_kampus_girisi: campus || undefined,
      p_arama: search.trim() || undefined,
      p_donem_id: external?.periodId || undefined,
      p_limit: PAGE,
      p_once_sira_no: before,
    })
    setLoading(false)
    if (rpcError) return setError(handleError(rpcError))
    setError(null)
    const list = data ?? []
    setRows((prev) => (before ? [...prev, ...list] : list))
    setHasMore(list.length === PAGE)
  }, [mode, external?.start, external?.end, external?.periodId, onlyRejected, campus, search, handleError])

  useEffect(() => {
    window.clearTimeout(debounce.current)
    debounce.current = window.setTimeout(() => void load(), 250)
    return () => window.clearTimeout(debounce.current)
  }, [load])

  // Canlı güncelleme: yeni kayıt geldiğinde listeyi yenile (RLS her abone için uygulanır).
  useEffect(() => {
    if (!live) return
    const channel = supabase
      .channel('erisim-kayitlari-canli')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'erisim_kayitlari' }, () => {
        window.clearTimeout(debounce.current)
        debounce.current = window.setTimeout(() => void load(), 800)
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [live, load])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyRejected} onChange={(e) => setOnlyRejected(e.target.checked)} /> Yalnızca reddedilenler
        </label>
        <Select aria-label="Kampüs girişi" className="w-40" value={campus} onChange={(e) => setCampus(e.target.value as typeof campus)}>
          <option value="">Tüm kampüs</option>
          <option value="kuzey">Kuzey</option>
          <option value="guney">Güney</option>
        </Select>
        <Input aria-label="Ara" className="w-64" placeholder="Ad, kart UID, plaka, kapı…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button variant="secondary" size="sm" onClick={() => load()}>Yenile</Button>
        {mode === 'guard' && <span className="text-xs text-slate-500">Yalnızca bugünün kayıtları gösterilir (tüm kampüs).</span>}
      </div>
      {error && <Alert tone="red">{error}</Alert>}
      <Table
        head={['Zaman', 'Sonuç', 'Nokta', 'Yön', 'Kaynak', 'Kişi / Kart / Plaka', 'Ret nedeni', 'İşlem yapan', 'Not']}
        empty={!loading && rows.length === 0}
      >
        {rows.map((r) => (
          <tr key={r.erisim_kaydi_id} className={r.sonuc === 'ret' ? 'bg-red-50/60' : undefined}>
            <Td>{mode === 'guard' ? formatTime(r.olay_zamani) : formatDateTime(r.olay_zamani)}</Td>
            <Td><Badge tone={r.sonuc === 'izin' ? 'green' : 'red'}>{label('erisim_sonucu', r.sonuc)}</Badge></Td>
            <Td>
              <span className="font-mono">{r.okuyucu_kodu ?? r.nokta_kodu}</span>{' '}
              <span className="text-xs text-slate-500">{label('kampus_girisi', r.kampus_girisi)}</span>
            </Td>
            <Td>{label('gecis_yonu', r.yon)} <span className="text-xs text-slate-500">({label('gecis_turu', r.gecis_turu)})</span></Td>
            <Td>{label('erisim_kaynagi', r.kaynak)}</Td>
            <Td>
              {r.kisi_adi ? <span>{r.kisi_adi} <span className="text-xs text-slate-500">{label('kullanici_turu', r.kisi_turu)}</span></span> : <span className="text-slate-500">{r.kaynak === 'manuel' || r.kaynak === 'fiziksel_manuel' ? '—' : 'Tanınmıyor'}</span>}
              {r.kart_uid && <div className="font-mono text-xs text-slate-500">{r.kart_uid}</div>}
              {r.plaka && <div className="font-mono text-xs text-slate-600">{r.plaka}</div>}
            </Td>
            <Td>{r.ret_nedeni ? label('ret_nedeni', r.ret_nedeni) : ''}</Td>
            <Td>{r.islem_yapan ? <span>{r.islem_yapan} <span className="text-xs text-slate-500">{r.terminal_kodu}</span></span> : ''}</Td>
            <Td className="whitespace-normal">
              {r.manuel_neden && <span>{label('gelis_nedeni', r.manuel_neden)}{r.manuel_neden_detayi ? `: ${r.manuel_neden_detayi}` : ''}</span>}
              {r.istisna && <Badge tone="amber">İstisna</Badge>} {r.cevrimdisi && <Badge tone="gray">Çevrimdışı aktarım</Badge>}
            </Td>
          </tr>
        ))}
      </Table>
      {loading && <Spinner />}
      {hasMore && !loading && (
        <Button variant="secondary" onClick={() => load(rows[rows.length - 1]?.sira_no)}>Daha eski kayıtlar</Button>
      )}
    </div>
  )
}
