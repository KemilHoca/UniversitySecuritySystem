// Akış 2: Turnike ekranındaki challenge QR'yi tarar ve oturum açmış kullanıcı olarak
// sunucuda yanıtlar. Kararı sunucu verir; izin çıkarsa turnikeye açma komutu gider.
import { useRef, useState } from 'react'
import { Platform, ScrollView, Text, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { Button, Card, Field, Message, s } from '@/components/ui'
import { errorMessage, label } from '@/lib/format'
import { supabase } from '@/lib/supabase'

type Result = { tone: 'success' | 'error'; text: string }

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions()
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  const [manual, setManual] = useState('')
  const handled = useRef(false)

  async function submit(content: string) {
    if (handled.current) return
    handled.current = true
    setBusy(true)
    if (!content.startsWith('USSC1:')) {
      setResult({ tone: 'error', text: 'Bu bir turnike geçiş QR kodu değil.' })
      setBusy(false)
      return
    }
    const { data, error } = await supabase.rpc('qr_challenge_yanitla', { p_qr_icerigi: content })
    setBusy(false)
    if (error) return setResult({ tone: 'error', text: errorMessage(error) })
    if (data?.sonuc === 'izin') setResult({ tone: 'success', text: 'Geçiş onaylandı. Turnike açılıyor.' })
    else setResult({ tone: 'error', text: `Geçiş reddedildi: ${label('ret_nedeni', data?.ret_nedeni)}` })
  }

  const again = () => {
    handled.current = false
    setResult(null)
    setManual('')
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {result ? (
        <Card>
          <Message tone={result.tone}>{result.text}</Message>
          <Button title="Tekrar tara" variant="secondary" onPress={again} />
          <Button title="Kapat" onPress={() => router.back()} />
        </Card>
      ) : !permission ? (
        <Text style={s.muted}>Kamera izni kontrol ediliyor…</Text>
      ) : !permission.granted ? (
        <Card title="Kamera izni gerekli">
          <Text style={s.muted}>Turnike ekranındaki QR kodunu okutabilmek için kamera erişimine izin verin. Kamera görüntüsü kaydedilmez.</Text>
          <Button title="İzin ver" onPress={requestPermission} />
        </Card>
      ) : (
        <View style={{ gap: 8 }}>
          <View style={{ height: 320, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={busy || handled.current ? undefined : ({ data }) => void submit(data)}
            />
          </View>
          <Text style={[s.muted, { textAlign: 'center' }]}>{busy ? 'Doğrulanıyor…' : 'QR kodunu çerçevenin içine getirin.'}</Text>
        </View>
      )}
      {(__DEV__ || Platform.OS === 'web') && !result && (
        <Card title="Geliştirme / web önizlemesi">
          <Text style={s.muted}>Kamera kullanılamıyorsa simülatördeki challenge QR içeriğini buraya yapıştırın.</Text>
          <Field label="QR içeriği" value={manual} onChangeText={setManual} autoCapitalize="none" placeholder="USSC1:…" />
          <Button title="Gönder" onPress={() => submit(manual.trim())} disabled={!manual.trim()} loading={busy} />
        </Card>
      )}
    </ScrollView>
  )
}
