import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { DemoBanner, Spinner } from './components/ui'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { LoginPage } from './pages/LoginPage'
import { MfaPage } from './pages/MfaPage'
import { TerminalPairPage } from './pages/TerminalPairPage'
import { GuardDashboard } from './pages/guard/GuardDashboard'
import { AdminHome } from './pages/admin/AdminHome'
import { UsersPage } from './pages/admin/UsersPage'
import { UserDetailPage } from './pages/admin/UserDetailPage'
import { ImportPage } from './pages/admin/ImportPage'
import { AccessLogsPage } from './pages/admin/AccessLogsPage'
import { AuditLogsPage } from './pages/admin/AuditLogsPage'
import { VisitorsPage } from './pages/admin/VisitorsPage'
import { TerminalsPage } from './pages/admin/TerminalsPage'
import { SettingsPage } from './pages/admin/SettingsPage'
import { DemoPage } from './pages/admin/DemoPage'

const adminNav = [
  { to: '/yonetim', label: 'Özet', end: true },
  { to: '/yonetim/kullanicilar', label: 'Kullanıcılar' },
  { to: '/yonetim/ice-aktar', label: 'İçe Aktar' },
  { to: '/yonetim/erisim-kayitlari', label: 'Erişim Kayıtları' },
  { to: '/yonetim/ziyaretciler', label: 'Ziyaretçiler' },
  { to: '/yonetim/denetim', label: 'Denetim Kayıtları' },
  { to: '/yonetim/terminaller', label: 'Terminaller' },
  { to: '/yonetim/ayarlar', label: 'Ayarlar' },
  { to: '/yonetim/demo', label: 'Demo' },
]
const guardNav = [{ to: '/guvenlik', label: 'Güvenlik Paneli' }]

export default function App() {
  const { status, profile } = useAuth()

  if (status === 'loading') {
    return (
      <>
        <DemoBanner />
        <Spinner label="Oturum kontrol ediliyor…" />
      </>
    )
  }

  if (status !== 'ready') {
    return (
      <>
        <DemoBanner />
        <Routes>
          <Route path="/terminal-eslestir" element={<TerminalPairPage />} />
          <Route path="*" element={status === 'mfa' ? <MfaPage /> : <LoginPage />} />
        </Routes>
      </>
    )
  }

  const isAdmin = profile?.kullanici_turu === 'yonetici'
  const home = isAdmin ? '/yonetim' : '/guvenlik'

  return (
    <Routes>
      <Route element={<Layout nav={isAdmin ? adminNav : guardNav} />}>
        <Route path="/hesap/parola" element={<ChangePasswordPage />} />
        {isAdmin ? (
          <>
            <Route path="/yonetim" element={<AdminHome />} />
            <Route path="/yonetim/kullanicilar" element={<UsersPage />} />
            <Route path="/yonetim/kullanicilar/:id" element={<UserDetailPage />} />
            <Route path="/yonetim/ice-aktar" element={<ImportPage />} />
            <Route path="/yonetim/erisim-kayitlari" element={<AccessLogsPage />} />
            <Route path="/yonetim/ziyaretciler" element={<VisitorsPage />} />
            <Route path="/yonetim/denetim" element={<AuditLogsPage />} />
            <Route path="/yonetim/terminaller" element={<TerminalsPage />} />
            <Route path="/yonetim/ayarlar" element={<SettingsPage />} />
            <Route path="/yonetim/demo" element={<DemoPage />} />
          </>
        ) : (
          <Route path="/guvenlik" element={<GuardDashboard />} />
        )}
        <Route path="/terminal-eslestir" element={<TerminalPairPage />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  )
}
