import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase, type Tables } from '../../lib/supabase'

export type Turnstile = Tables<'turnikeler'>
export type Barrier = Tables<'arac_bariyerleri'>

export interface Gates {
  turnstiles: Turnstile[]
  barriers: Barrier[]
  /** Aktif terminalin manuel açabildiği kapı kimlikleri (görüntüleme amaçlı; sunucu ayrıca doğrular). */
  scope: Set<string>
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

export function useGates(): Gates {
  const { profile, handleError } = useAuth()
  const [turnstiles, setTurnstiles] = useState<Turnstile[]>([])
  const [barriers, setBarriers] = useState<Barrier[]>([])
  const [scope, setScope] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [t, b, s] = await Promise.all([
      supabase.from('turnikeler').select('*').order('kampus_girisi').order('sira_no'),
      supabase.from('arac_bariyerleri').select('*').order('kampus_girisi').order('sira_no'),
      profile?.terminal_id
        ? supabase.from('terminal_kapi_yetkileri').select('turnike_id, bariyer_id').eq('terminal_id', profile.terminal_id)
        : Promise.resolve({ data: [], error: null }),
    ])
    setLoading(false)
    const err = t.error ?? b.error ?? s.error
    if (err) return setError(handleError(err))
    setError(null)
    setTurnstiles(t.data ?? [])
    setBarriers(b.data ?? [])
    setScope(new Set((s.data ?? []).flatMap((r) => [r.turnike_id, r.bariyer_id]).filter(Boolean) as string[]))
  }, [profile?.terminal_id, handleError])

  useEffect(() => {
    void reload()
    const channel = supabase
      .channel('kapi-durumlari')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'turnikeler' }, () => void reload())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'arac_bariyerleri' }, () => void reload())
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [reload])

  return { turnstiles, barriers, scope, loading, error, reload }
}
