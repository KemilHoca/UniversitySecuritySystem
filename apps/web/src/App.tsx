import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { DemoBanner, Spinner } from './components/ui'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { LoginPage } from './pages/LoginPage'
import { MfaPage } from './pages/MfaPage'
import { TerminalPairPage } from './pages/TerminalPairPage'

// Yönetici ve güvenlik sayfaları ayrı paketlere bölünür; ilk yükleme küçülür.
const GuardDashboard = lazy(() => import('./pages/guard/GuardDashboard').then((m) => ({ default: m.GuardDashboard })))
const AdminHome = lazy(() => import('./pages/admin/AdminHome').then((m) => ({ default: m.AdminHome })))
const UsersPage = lazy(() => import('./pages/admin/UsersPage').then((m) => ({ default: m.UsersPage })))
const UserDetailPage = lazy(() => import('./pages/admin/UserDetailPage').then((m) => ({ default: m.UserDetailPage })))
const ImportPage = lazy(() => import('./pages/admin/ImportPage').then((m) => ({ default: m.ImportPage })))
const AccessLogsPage = lazy(() => import('./pages/admin/AccessLogsPage').then((m) => ({ default: m.AccessLogsPage })))
const AuditLogsPage = lazy(() => import('./pages/admin/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })))
const VisitorsPage = lazy(() => import('./pages/admin/VisitorsPage').then((m) => ({ default: m.VisitorsPage })))
const TerminalsPage = lazy(() => import('./pages/admin/TerminalsPage').then((m) => ({ default: m.TerminalsPage })))
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const DemoPage = lazy(() => import('./pages/admin/DemoPage').then((m) => ({ default: m.DemoPage })))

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
