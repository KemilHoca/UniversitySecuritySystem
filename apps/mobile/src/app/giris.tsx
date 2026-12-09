import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '@/auth/AuthProvider'
import { Button, Card, DemoBanner, Field, Message, s } from '@/components/ui'
import { errorMessage } from '@/lib/format'
import { configError } from '@/lib/supabase'

export default function LoginScreen() {
  const { profile, signIn, notice } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (profile) return <Redirect href="/gecis" />

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <DemoBanner />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[s.content, { paddingTop: 40 }]} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 4, marginBottom: 8 }}>
            <Text style={s.h1}>Kampüs Geçiş</Text>
            <Text style={s.muted}>Öğrenci ve personel uygulaması</Text>
          </View>
          {configError && <Message tone="error">{configError}</Message>}
          {notice && <Message tone="warn">{notice}</Message>}
          <Card>
            <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
            <Field label="Parola" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={submit} />
            {error && <Message tone="error">{error}</Message>}
            <Button title="Giriş yap" onPress={submit} loading={busy} disabled={!email || !password} />
          </Card>
          <Text style={[s.muted, { textAlign: 'center' }]}>Açık kayıt yoktur; hesaplar üniversite tarafından oluşturulur.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
