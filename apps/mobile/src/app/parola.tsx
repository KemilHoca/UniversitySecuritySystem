import { useState } from 'react'
import { ScrollView, Text } from 'react-native'
import { Button, Card, Field, Message, s } from '@/components/ui'
import { callFunction } from '@/lib/functions'

export default function ChangePasswordScreen() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function submit() {
    setMessage(null)
    if (next !== repeat) return setMessage({ tone: 'error', text: 'Yeni parola ile tekrarı aynı değil.' })
    setBusy(true)
    try {
      await callFunction('parola-degistir', { mevcut_parola: current, yeni_parola: next })
      setMessage({ tone: 'success', text: 'Parolanız değiştirildi.' })
      setCurrent('')
      setNext('')
      setRepeat('')
    } catch (e) {
      setMessage({ tone: 'error', text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Card>
        <Field label="Mevcut parola" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="password" textContentType="password" />
        <Field label="Yeni parola" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Text style={s.muted}>En az 10 karakter; küçük harf, büyük harf ve rakam içermeli.</Text>
        <Field label="Yeni parola (tekrar)" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Button title="Parolayı değiştir" onPress={submit} loading={busy} disabled={!current || !next || !repeat} />
      </Card>
    </ScrollView>
  )
}
