import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { label } from '../lib/format'
import { Badge, Button, DemoBanner, Spinner } from './ui'

export interface NavItem {
  to: string
  label: string
  end?: boolean
}

export function Layout({ nav }: { nav: NavItem[] }) {
  const { profile, signOut, idleSecondsLeft } = useAuth()
  return (
    <div className="flex min-h-full flex-col">
      <DemoBanner />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold">Kampüs Güvenlik</span>
            <Badge tone={profile?.kullanici_turu === 'yonetici' ? 'blue' : 'green'}>{label('kullanici_turu', profile?.kullanici_turu)}</Badge>
            {profile?.terminal_kodu && (
              <Badge tone="amber">{profile.terminal_kodu} · {label('kampus_girisi', profile.kampus_girisi)} kulübesi</Badge>
            )}
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Ana menü">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-700">{profile?.ad} {profile?.soyad}</span>
            <NavLink to="/hesap/parola" className="text-blue-700 underline">Parolamı Değiştir</NavLink>
            <Button variant="secondary" size="sm" onClick={() => signOut()}>Çıkış</Button>
          </div>
        </div>
      </header>
      {idleSecondsLeft !== null && (
        <div role="alert" className="bg-red-700 px-4 py-2 text-center text-sm font-medium text-white">
          İşlem yapılmadığı için oturumunuz {idleSecondsLeft} saniye içinde kapanacak. Devam etmek için fareyi oynatın veya bir tuşa basın.
        </div>
      )}
      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-4">
        <Suspense fallback={<Spinner label="Sayfa yükleniyor…" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
