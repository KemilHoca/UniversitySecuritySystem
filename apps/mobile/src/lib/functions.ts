import { publishableKey, supabase, supabaseUrl } from './supabase'

/** Edge Function çağrısı; sunucunun Türkçe hata mesajını korur. */
export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Oturum bulunamadı. Lütfen yeniden giriş yapın.')
  let res: Response
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify(body ?? {}),
    })
  } catch {
    throw new Error('Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((json as { hata?: string }).hata ?? 'İşlem başarısız.')
  return json as T
}
