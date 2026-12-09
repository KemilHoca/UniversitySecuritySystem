// Kulübe bilgisayarını güvenlik terminali olarak eşleştirme. Yönetici panelinde üretilen
// tek kullanımlık kod gerekir. Tarayıcı dışa aktarılamaz bir anahtar çifti üretir.
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, Field, Input } from '../components/ui'
import { errorMessage } from '../lib/errors'
import { formatDateTime } from '../lib/format'
import { callFunction } from '../lib/functions'
import { clearTerminalDevice, generateDeviceKeys, loadTerminalDevice, saveTerminalDevice, type TerminalDevice } from '../lib/terminalDevice'

export function TerminalPairPage() {
  const [device, setDevice] = useState<TerminalDevice | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void loadTerminalDevice().then(setDevice)
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { keyPair, publicJwk } = await generateDeviceKeys()
      const result = await callFunction<{ terminal_cihaz_id: string; terminal_kodu: string }>(
        'terminal-eslestir',
        { eslestirme_kodu: code.trim().toUpperCase(), acik_anahtar_jwk: publicJwk },
        { auth: false },
      )
      const paired: TerminalDevice = { terminalDeviceId: result.terminal_cihaz_id, terminalCode: result.terminal_kodu, keyPair, pairedAt: new Date().toISOString() }
      await saveTerminalDevice(paired)
      setDevice(paired)
      setCode('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function forget() {
    if (!window.confirm('Bu bilgisayarın terminal kaydı bu tarayıcıdan silinecek. Yeniden kullanmak için yeni eşleştirme kodu gerekir. Devam edilsin mi?')) return
    await clearTerminalDevice()
    setDevice(null)
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-12">
      <h1 className="text-center text-2xl font-semibold">Güvenlik terminali eşleştirme</h1>
      <Card>
        {device ? (
          <div className="flex flex-col gap-3">
            <Alert tone="green" title="Bu bilgisayar eşleştirilmiş">
              Terminal: <strong>{device.terminalCode}</strong> · Eşleştirme: {formatDateTime(device.pairedAt)}
            </Alert>
            <p className="text-sm text-slate-600">
              Güvenlik görevlileri bu bilgisayardan kendi hesaplarıyla giriş yapabilir. Manuel açma yetkisi yalnızca bu terminalin kapılarıyla sınırlıdır.
            </p>
            <div className="flex gap-2">
              <Link to="/giris"><Button>Giriş ekranına git</Button></Link>
              <Button variant="secondary" onClick={forget}>Bu tarayıcıdaki kaydı sil</Button>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={onSubmit}>
            <p className="text-sm text-slate-700">
              Yönetici panelindeki <em>Terminaller</em> sayfasında bu kulübe için üretilen 10 karakterlik eşleştirme kodunu girin. Kod tek kullanımlıktır ve 10 dakika geçerlidir.
            </p>
            <Field label="Eşleştirme kodu" required>
              {(id) => <Input id={id} value={code} maxLength={10} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono tracking-widest" required />}
            </Field>
            {error && <Alert tone="red">{error}</Alert>}
            <Button type="submit" disabled={busy || code.trim().length !== 10}>{busy ? 'Eşleştiriliyor…' : 'Eşleştir'}</Button>
          </form>
        )}
      </Card>
      <Alert tone="gray">
        Not: Tarayıcı tabanlı bu demo, fiziksel cihazı yüzde yüz güvenceyle tanıyamaz. Anahtar bu tarayıcı profilinde, dışa aktarılamaz biçimde saklanır.
      </Alert>
    </div>
  )
}
