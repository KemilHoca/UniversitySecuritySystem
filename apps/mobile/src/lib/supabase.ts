import 'react-native-url-polyfill/auto'
import { AppState, Platform } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../../../supabase/types/database'
import { sessionStorage } from './storage'

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''
export const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''

export const configError = !supabaseUrl || !publishableKey
  ? 'EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY tanımlanmalıdır (.env.local).'
  : null

/** Yalnızca yayınlanabilir (publishable) anahtar. Gizli anahtar uygulamaya asla konmaz. */
export const supabase = createClient<Database>(supabaseUrl || 'http://127.0.0.1', publishableKey || 'eksik', {
  auth: {
    storage: sessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})

// Uygulama ön plandayken belirteç yenilemesi çalışır, arka planda durur (Supabase önerisi).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Functions = Database['public']['Functions']
