// Kullanıcının yalnızca KENDİ geçiş geçmişi (sunucu RPC'si auth.uid() ile sınırlar).
import { useCallback, useState } from 'react'
import { FlatList, RefreshControl, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Button, colors, DemoBanner, Message, s } from '@/components/ui'
import { errorMessage, formatDateTime, label } from '@/lib/format'
import { supabase, type Functions } from '@/lib/supabase'

type Row = Functions['gecis_gecmisim']['Returns'][number]
const PAGE = 30

export default function HistoryScreen() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const load = useCallback(async (before?: number) => {
    setLoading(true)
    const { data, error: rpcError } = await supabase.rpc('gecis_gecmisim', { p_limit: PAGE, p_once_sira_no: before })
    setLoading(false)
    if (rpcError) return setError(errorMessage(rpcError))
    setError(null)
    const list = data ?? []
    setRows((prev) => (before ? [...prev, ...list] : list))
    setHasMore(list.length === PAGE)
  }, [])

  useFocusEffect(useCallback(() => { void load() }, [load]))

  return (
    <View style={s.screen}>
      <DemoBanner />
      <FlatList
        contentContainerStyle={s.content}
        data={rows}
        keyExtractor={(r) => String(r.sira_no)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}
        ListHeaderComponent={error ? <Message tone="error">{error}</Message> : undefined}
        ListEmptyComponent={!loading ? <Text style={[s.muted, { textAlign: 'center' }]}>Henüz geçiş kaydınız yok.</Text> : undefined}
        renderItem={({ item }) => (
          <View style={[s.card, { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }]} accessible
            accessibilityLabel={`${formatDateTime(item.olay_zamani)}, ${label('gecis_yonu', item.yon)}, ${item.sonuc === 'izin' ? 'izin verildi' : 'reddedildi'}`}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{formatDateTime(item.olay_zamani)}</Text>
              <Text style={s.muted}>
                {label('kampus_girisi', item.kampus_girisi)} · {item.nokta_kodu} · {label('gecis_turu', item.gecis_turu)} {label('gecis_yonu', item.yon).toLocaleLowerCase('tr-TR')}
              </Text>
              <Text style={s.muted}>Kaynak: {label('erisim_kaynagi', item.kaynak)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: item.sonuc === 'izin' ? colors.success : colors.danger, fontWeight: '700' }}>{item.sonuc === 'izin' ? 'İzin' : 'Ret'}</Text>
              {item.ret_nedeni && <Text style={[s.muted, { maxWidth: 130, textAlign: 'right' }]}>{label('ret_nedeni', item.ret_nedeni)}</Text>}
            </View>
          </View>
        )}
        ListFooterComponent={hasMore ? <Button title="Daha eski kayıtlar" variant="secondary" onPress={() => load(rows[rows.length - 1]?.sira_no)} /> : undefined}
      />
    </View>
  )
}
