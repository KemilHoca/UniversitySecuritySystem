// Mobil oturum. Uygulama öğrenci ve personel içindir; güvenlik görevlisi ve yönetici
// hesapları bu uygulamayı kullanmaz (güvenlik işlemleri kulübe bilgisayarındadır).
// Not: Bu kontrol kullanıcı deneyimi içindir; asıl yetki RLS / RPC'lerde uygulanır.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorMessage } from '../lib/format'
import { supabase, type Functions } from '../lib/supabase'

type Profile = Functions['oturum_bilgim']['Returns'][number]

interface AuthValue {
  loading: boolean
  profile: Profile | null
  notice: string | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: (notice?: string) => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)
export const useAuth = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth, AuthProvider içinde kullanılmalı.')
  return v
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const signOut = useCallback(async (message?: string) => {
    await supabase.auth.signOut({ scope: 'local' })
    setProfile(null)
    setNotice(message ?? null)
  }, [])

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('oturum_bilgim')
    const p = data?.[0] ?? null
    if (error || !p) return signOut(error ? errorMessage(error) : 'Hesabınız aktif değil veya sisteme kayıtlı değil.')
    if (p.kullanici_turu !== 'ogrenci' && p.kullanici_turu !== 'personel') {
      return signOut('Bu uygulama öğrenci ve personel içindir. Güvenlik ve yönetim işlemleri web panelinden yapılır.')
    }
    setProfile(p)
    setNotice(null)
  }, [signOut])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) await load()
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setProfile(null)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) throw error
    await load()
  }, [load])

  const value = useMemo(() => ({ loading, profile, notice, signIn, signOut }), [loading, profile, notice, signIn, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
