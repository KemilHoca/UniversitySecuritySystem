// "Demo Verilerini Başlangıç Durumuna Döndür". Otomatik/periyodik sıfırlama yoktur.
// Sunucu; yönetici + MFA, DEMO ortam kodu, proje ref eşleşmesi ve açık onay metnini doğrular.
import { useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { Alert, Button, Card, Field, Input, PageHeader } from '../../components/ui'
import { projectRef, supabase } from '../../lib/supabase'

const CONFIRM_TEXT = 'DEMO VERILERINI SIFIRLA'

export function DemoPage() {
  const { handleError } = useAuth()
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null)

  async function reset() {
    if (!window.confirm('Demo verileri başlangıç durumuna döndürülecek. Diğer kullanıcıların oturumları kapanacak. Emin misiniz?')) return
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.rpc('demo_verilerini_sifirla', { p_proje_ref: projectRef, p_onay_metni: confirm })
    setBusy(false)
    if (error) return setMessage({ tone: 'red', text: handleError(error) })
    setConfirm('')
    setMessage({ tone: 'green', text: 'Demo verileri başlangıç durumuna döndürüldü. Yeni bir demo dönemi açıldı. Yönetici parolanız ve MFA kaydınız korunmuştur.' })
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageHeader title="Demo verileri" />
      <Card title="Demo Verilerini Başlangıç Durumuna Döndür">
        <div className="flex flex-col gap-3 text-sm">
          <p>Bu işlem:</p>
          <ul className="list-disc pl-5 text-slate-700">
            <li>Demo hesaplarını, kartları, araçları, izinleri, ziyaretçileri ve ayarları başlangıç durumuna döndürür; öğrenci, personel ve güvenlik demo hesaplarının parolalarını ve MFA kayıtlarını sıfırlar.</li>
            <li><strong>Yönetici hesabının parolasına ve MFA kaydına dokunmaz</strong> (canlı demoda herkese açık demo parolasıyla yönetici hesabının ele geçirilmesini önler).</li>
            <li>Erişim ve denetim kayıtlarını <strong>silmez</strong> (değiştirilemezler); yeni bir demo dönemi açar. Eski dönem kayıtları Erişim Kayıtları sayfasından seçilerek görülebilir.</li>
            <li>Şemayı, migration'ları, envanteri, terminal eşleştirmelerini, denetleyici anahtarlarını ve Supabase proje ayarlarını değiştirmez.</li>
            <li>Sıfırlama denetim kaydına yazılır.</li>
          </ul>
          <p>Bağlı proje: <code className="font-mono">{projectRef || '(tanımlı değil)'}</code>. Sunucu bu değeri veritabanında kayıtlı demo projesiyle karşılaştırır; eşleşmezse işlem yapılmaz.</p>
          <Field label={`Onaylamak için "${CONFIRM_TEXT}" yazın`}>
            {(id) => <Input id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />}
          </Field>
          {message && <Alert tone={message.tone}>{message.text}</Alert>}
          <div><Button variant="danger" disabled={busy || confirm !== CONFIRM_TEXT || !projectRef} onClick={reset}>{busy ? 'Sıfırlanıyor…' : 'Demo verilerini sıfırla'}</Button></div>
        </div>
      </Card>
    </div>
  )
}
