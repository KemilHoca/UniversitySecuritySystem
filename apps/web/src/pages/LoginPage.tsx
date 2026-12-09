import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { consumeLogoutMessage, useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input } from '../components/ui'
import { errorMessage } from '../lib/errors'

export function LoginPage() {
  const { signIn, error: authError, status } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice] = useState(() => consumeLogoutMessage())

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email, password)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-12">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Kampüs Güvenlik Sistemi</h1>
        <p className="mt-1 text-sm text-slate-600">Güvenlik ve yönetici paneli</p>
      </div>
      {notice && <Alert tone="amber">{notice}</Alert>}
      {status === 'terminal' && authError && <Alert tone="red" title="Terminal doğrulanamadı">{authError}</Alert>}
      <Card>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label="E-posta" required>
            {(id) => <Input id={id} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />}
          </Field>
          <Field label="Parola" required>
            {(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />}
          </Field>
          {error && <Alert tone="red">{error}</Alert>}
          <Button type="submit" disabled={busy}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</Button>
        </form>
      </Card>
      <p className="text-center text-xs text-slate-500">
        Açık kayıt yoktur; hesaplar üniversite tarafından oluşturulur.
        <br />
        Kulübe bilgisayarı kurulumu: <Link className="text-blue-700 underline" to="/terminal-eslestir">terminal eşleştirme</Link>
      </p>
    </div>
  )
}
