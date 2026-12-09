import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../../../supabase/types/database'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !publishableKey) {
  throw new Error('VITE_SUPABASE_URL ve VITE_SUPABASE_PUBLISHABLE_KEY tanımlanmalıdır (.env.local).')
}

/** Yalnızca yayınlanabilir (publishable/anon) anahtar. Gizli anahtar tarayıcıya asla konmaz. */
export const supabase = createClient<Database>(url, publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

export const supabaseUrl = url
export const projectRef = (import.meta.env.VITE_SUPABASE_PROJECT_REF as string | undefined) ?? ''

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T]
export type Functions = Database['public']['Functions']
