// Yönetici için zorunlu TOTP (Authenticator uygulaması) kaydı ve doğrulaması.
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, Spinner } from '../components/ui'
import { errorMessage } from '../lib/errors'
import { supabase } from '../lib/supabase'

interface Enrollment {
  factorId: string
  qrCode?: string
  secret?: string
}

export function MfaPage() {
  const { continueAfterMfa, signOut } = useAuth()
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { data, error: listError } = await supabase.auth.mfa.listFactors()
        if (listError) throw listError
        const verified = data.totp.find((f) => f.status === 'verified')
        if (verified) {
          if (!cancelled) setEnrollment({ factorId: verified.id })
          return
        }
        // Yarım kalmış (doğrulanmamış) kayıtları temizle ve yeni kayıt başlat.
        for (const f of data.all.filter((f) => f.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
        const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Yönetici ${new Date().toISOString()}` })
        if (enrollError) throw enrollError
        if (!cancelled) {
          setIsNew(true)
          setEnrollment({ factorId: enrolled.id, qrCode: enrolled.totp.qr_code, secret: enrolled.totp.secret })
        }
      } catch (e) {
        if (!cancelled) setError(errorMessage(e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!enrollment) return
    setBusy(true)
    setError(null)
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code: code.trim() })
      if (verifyError) throw verifyError
      await continueAfterMfa()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-12">
      <h1 className="text-center text-2xl font-semibold">İki adımlı doğrulama</h1>
      <Card>
        {!enrollment && !error && <Spinner />}
        {enrollment && (
          <form className="flex flex-col gap-4" onSubmit={onSubmit}>
            {isNew ? (
              <>
                <Alert tone="blue">
                  Yönetici hesapları için iki adımlı doğrulama zorunludur. Bir Authenticator uygulamasıyla (ör. Google Authenticator, Microsoft Authenticator) aşağıdaki QR kodunu okutun.
                </Alert>
                {enrollment.qrCode && <img src={enrollment.qrCode} alt="TOTP kayıt QR kodu" className="mx-auto h-48 w-48 border border-slate-200" />}
                <p className="break-all text-center text-xs text-slate-600">Elle giriş anahtarı: <code>{enrollment.secret}</code></p>
              </>
            ) : (
              <p className="text-sm text-slate-700">Authenticator uygulamanızdaki 6 haneli kodu girin.</p>
            )}
            <Field label="Doğrulama kodu" required>
              {(id) => (
                <Input id={id} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
              )}
            </Field>
            {error && <Alert tone="red">{error}</Alert>}
            <Button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Doğrulanıyor…' : 'Doğrula ve devam et'}</Button>
          </form>
        )}
        {!enrollment && error && <Alert tone="red">{error}</Alert>}
        <Button variant="ghost" className="mt-3 w-full" onClick={() => signOut()}>Çıkış yap</Button>
      </Card>
    </div>
  )
}
