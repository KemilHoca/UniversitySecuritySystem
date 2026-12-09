import { supabase, supabaseUrl } from './supabase'

export class FunctionError extends Error {
  status: number
  code?: string
  constructor(status: number, message: string, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Edge Function çağrısı. Sunucunun Türkçe hata mesajını korur. */
export async function callFunction<T>(name: string, body: unknown, options: { auth?: boolean } = {}): Promise<T> {
  const { auth = true } = options
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
  }
  if (auth) {
    const { data } = await supabase.auth.getSession()
    if (!data.session) throw new FunctionError(401, 'Oturum bulunamadı. Lütfen giriş yapın.')
    headers.Authorization = `Bearer ${data.session.access_token}`
  }
  let res: Response
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/${name}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}) })
  } catch {
    throw new FunctionError(0, 'Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new FunctionError(res.status, data?.hata ?? 'İşlem başarısız.', data?.kod)
  return data as T
}
