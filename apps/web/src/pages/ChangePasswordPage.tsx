import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, PageHeader } from '../components/ui'
import { callFunction } from '../lib/functions'

export function ChangePasswordPage() {
  const { handleError } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setDone(false)
    if (next !== repeat) return setError('Yeni parola ile tekrarı aynı değil.')
    setBusy(true)
    try {
      await callFunction('parola-degistir', { mevcut_parola: current, yeni_parola: next })
      setDone(true)
      setCurrent('')
      setNext('')
      setRepeat('')
    } catch (err) {
      setError(handleError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader title="Parolamı Değiştir" />
      <Card>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label="Mevcut parola" required>
            {(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />}
          </Field>
          <Field label="Yeni parola" hint="En az 10 karakter; küçük harf, büyük harf ve rakam içermeli." required>
            {(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={10} />}
          </Field>
          <Field label="Yeni parola (tekrar)" required>
            {(id) => <Input id={id} type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />}
          </Field>
          {error && <Alert tone="red">{error}</Alert>}
          {done && <Alert tone="green">Parolanız değiştirildi.</Alert>}
          <Button type="submit" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Parolayı değiştir'}</Button>
        </form>
      </Card>
    </div>
  )
}
