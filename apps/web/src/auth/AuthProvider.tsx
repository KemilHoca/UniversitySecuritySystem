// Oturum yönetimi. Not: Buradaki kontroller kullanıcı deneyimi içindir; gerçek yetki
// kararları veritabanında (RLS / RPC) ve Edge Function'larda verilir.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { errorMessage, isAuthError } from '../lib/errors'
import { callFunction } from '../lib/functions'
import { supabase, type Functions } from '../lib/supabase'
import { loadTerminalDevice, sessionIdFromJwt, signTerminalProof } from '../lib/terminalDevice'

export type Profile = Functions['oturum_bilgim']['Returns'][number]
type Status = 'loading' | 'signedOut' | 'mfa' | 'terminal' | 'ready'

const IDLE_LIMIT_MS = 5 * 60_000
const IDLE_WARNING_MS = 4 * 60_000
const HEARTBEAT_MS = 30_000
const LOGOUT_MESSAGE_KEY = 'uss-cikis-nedeni'

interface AuthContextValue {
  status: Status
  profile: Profile | null
  error: string | null
  idleSecondsLeft: number | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: (reason?: string) => Promise<void>
  continueAfterMfa: () => Promise<void>
  /** Bir yetki hatası alındığında oturumun hâlâ geçerli olup olmadığını sunucuya sorar. */
  handleError: (err: unknown) => string
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.')
  return ctx
}

export function consumeLogoutMessage(): string | null {
  const m = sessionStorage.getItem(LOGOUT_MESSAGE_KEY)
  sessionStorage.removeItem(LOGOUT_MESSAGE_KEY)
  return m
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [idleSecondsLeft, setIdleSecondsLeft] = useState<number | null>(null)
  const lastActivity = useRef(Date.now())
  const lastHeartbeat = useRef(0)

  const signOut = useCallback(async (reason?: string) => {
    if (reason) sessionStorage.setItem(LOGOUT_MESSAGE_KEY, reason)
    try {
      await supabase.rpc('panel_oturumunu_kapat')
    } catch {
      /* oturum zaten kapanmış olabilir */
    }
    await supabase.auth.signOut({ scope: 'local' })
    setProfile(null)
    setError(null)
    setStatus('signedOut')
  }, [])

  const fetchProfile = useCallback(async (): Promise<Profile | null> => {
    const { data, error: rpcError } = await supabase.rpc('oturum_bilgim')
    if (rpcError) throw rpcError
    return data?.[0] ?? null
  }, [])

  const startPanel = useCallback(async (p: Profile) => {
    if (p.kullanici_turu === 'guvenlik') {
      const device = await loadTerminalDevice()
      if (!device) {
        setStatus('terminal')
        setError('Bu bilgisayar bir güvenlik terminali olarak eşleştirilmemiş. Güvenlik paneline yalnızca Kuzey veya Güney kulübesindeki yetkili bilgisayardan girilebilir.')
        await supabase.auth.signOut({ scope: 'local' })
        return
      }
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token ?? ''
      await callFunction('panel-oturumu', await signTerminalProof(device, sessionIdFromJwt(token)))
    } else {
      await callFunction('panel-oturumu', {})
    }
    const fresh = await fetchProfile()
    if (!fresh?.panel_oturumu_gecerli) throw new Error('Panel oturumu başlatılamadı.')
    lastActivity.current = Date.now()
    lastHeartbeat.current = Date.now()
    setProfile(fresh)
    setError(null)
    setStatus('ready')
  }, [fetchProfile])

  const resolveOnce = async () => {
    try {
      const p = await fetchProfile()
      if (!p) return signOut('Hesabınız aktif değil veya bu sisteme kayıtlı değil.')
      if (p.kullanici_turu === 'ogrenci' || p.kullanici_turu === 'personel') {
        return signOut('Web paneli yalnızca güvenlik görevlileri ve yöneticiler içindir. Öğrenci ve personel mobil uygulamayı kullanır.')
      }
      setProfile(p)
      if (p.panel_oturumu_gecerli) {
        setStatus('ready')
        return
      }
      if (p.kullanici_turu === 'yonetici') {
        const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (data?.currentLevel !== 'aal2') {
          setStatus('mfa')
          return
        }
      }
      await startPanel(p)
    } catch (e) {
      await signOut(errorMessage(e))
    }
  }
  // Aynı anda iki çözümleme çalışmasın (React StrictMode efektleri iki kez çalıştırır).
  const resolving = useRef<Promise<void> | null>(null)
  const resolve = useCallback(async () => {
    if (resolving.current) return resolving.current
    resolving.current = resolveOnce().finally(() => {
      resolving.current = null
    })
    return resolving.current
  }, []) // eslint-disable-line react-hooks/exhaustive-deps



  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) void resolve()
      else setStatus('signedOut')
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null)
        setStatus((s) => (s === 'terminal' ? s : 'signedOut'))
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [resolve])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (authError) throw authError
    await resolve()
  }, [resolve])

  const continueAfterMfa = useCallback(async () => {
    const p = profile ?? (await fetchProfile())
    if (!p) return signOut()
    try {
      await startPanel(p)
    } catch (e) {
      await signOut(errorMessage(e))
    }
  }, [profile, fetchProfile, startPanel, signOut])

  const heartbeat = useCallback(async () => {
    lastHeartbeat.current = Date.now()
    const { data, error: rpcError } = await supabase.rpc('panel_etkinligi_bildir')
    if (rpcError || data !== true) {
      await signOut('5 dakika işlem yapılmadığı veya oturum geçersiz olduğu için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.')
    }
  }, [signOut])

  const handleError = useCallback((err: unknown) => {
    if (isAuthError(err)) void heartbeat()
    return errorMessage(err)
  }, [heartbeat])

  // 5 dakika hareketsizlik: istemci zamanlayıcısı + sunucu nabzı (sunucu da ayrıca zorlar).
  useEffect(() => {
    if (status !== 'ready') return
    const mark = () => {
      lastActivity.current = Date.now()
    }
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))
    const timer = window.setInterval(() => {
      const idle = Date.now() - lastActivity.current
      if (idle >= IDLE_LIMIT_MS) {
        void signOut('5 dakika işlem yapılmadığı için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.')
        return
      }
      setIdleSecondsLeft(idle >= IDLE_WARNING_MS ? Math.ceil((IDLE_LIMIT_MS - idle) / 1000) : null)
      if (lastActivity.current > lastHeartbeat.current && Date.now() - lastHeartbeat.current >= HEARTBEAT_MS) {
        void heartbeat()
      }
    }, 1000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark))
      window.clearInterval(timer)
      setIdleSecondsLeft(null)
    }
  }, [status, signOut, heartbeat])

  const value = useMemo<AuthContextValue>(
    () => ({ status, profile, error, idleSecondsLeft, signIn, signOut, continueAfterMfa, handleError }),
    [status, profile, error, idleSecondsLeft, signIn, signOut, continueAfterMfa, handleError],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
