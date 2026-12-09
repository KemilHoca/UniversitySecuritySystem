// Akış 1: Uygulama kısa ömürlü, tek kullanımlık dinamik QR gösterir; turnike okuyucusu okur.
// QR içinde kişisel veri yoktur: yalnızca sunucunun ürettiği rastgele belirteç.
// Akış 2: "Turnike QR kodunu okut" ile turnike ekranındaki challenge QR taranır.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { router, useFocusEffect } from 'expo-router'
import { useAuth } from '@/auth/AuthProvider'
import { Button, Card, DemoBanner, Message, s } from '@/components/ui'
import { errorMessage } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface QrToken {
  belirtec: string
  son_gecerlilik: string
}

const REFRESH_BEFORE_MS = 4000

export default function PassScreen() {
  const { profile } = useAuth()
  const [qr, setQr] = useState<QrToken | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [active, setActive] = useState(false)
  const loading = useRef(false)

  const fetchQr = useCallback(async () => {
    if (loading.current) return
    loading.current = true
    const { data, error: rpcError } = await supabase.rpc('qr_kodu_olustur')
    loading.current = false
    if (rpcError) {
      setQr(null)
      setError(errorMessage(rpcError))
      return
    }
    setError(null)
    setQr(data?.[0] ?? null)
  }, [])

  // QR yalnızca ekran açıkken üretilir ve yenilenir (gereksiz belirteç üretilmez).
  useFocusEffect(
    useCallback(() => {
      setActive(true)
      void fetchQr()
      return () => {
        setActive(false)
        setQr(null)
      }
    }, [fetchQr]),
  )

  useEffect(() => {
    if (!active) return
    const t = setInterval(() => {
      if (!qr) return
      const left = new Date(qr.son_gecerlilik).getTime() - Date.now()
      setSecondsLeft(Math.max(0, Math.ceil(left / 1000)))
      if (left <= REFRESH_BEFORE_MS) void fetchQr()
    }, 500)
    return () => clearInterval(t)
  }, [active, qr, fetchQr])

  return (
    <View style={s.screen}>
      <DemoBanner />
      <ScrollView contentContainerStyle={s.content}>
        <Card title={`${profile?.ad ?? ''} ${profile?.soyad ?? ''}`}>
          <Text style={s.muted}>Turnikedeki QR okuyucusuna aşağıdaki kodu gösterin. Kod tek kullanımlıktır ve birkaç saniyede bir yenilenir.</Text>
          {error && <Message tone="error">{error}</Message>}
          {qr && (
            <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }} accessible accessibilityLabel={`Geçiş QR kodu, ${secondsLeft} saniye geçerli`}>
              <View style={{ padding: 12, backgroundColor: '#fff' }}>
                <QRCode value={qr.belirtec} size={240} ecl="M" />
              </View>
              <Text style={{ fontSize: 15 }}>Kalan süre: {secondsLeft} sn</Text>
              {__DEV__ && <Text selectable style={[s.muted, { fontSize: 10 }]}>Geliştirme: {qr.belirtec}</Text>}
            </View>
          )}
          {!qr && !error && <Text style={s.muted}>QR kodu hazırlanıyor…</Text>}
          <Button title="Yeni kod üret" variant="secondary" onPress={fetchQr} />
        </Card>
        <Card title="Turnikede QR mı görünüyor?">
          <Text style={s.muted}>Bazı turnikeler ekranda QR gösterir. Bu kodu telefonunuzla okutarak geçiş yapabilirsiniz.</Text>
          <Button title="Turnike QR kodunu okut" onPress={() => router.push('/tara')} />
        </Card>
        <Text style={[s.muted, { textAlign: 'center' }]}>QR kodunda kişisel bilginiz bulunmaz. Doğrulama sunucuda yapılır.</Text>
      </ScrollView>
    </View>
  )
}
