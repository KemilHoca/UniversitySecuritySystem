/** Supabase / PostgREST / Edge Function hatalarından kullanıcıya gösterilecek Türkçe mesaj. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Bilinmeyen hata.'
  if (typeof err === 'string') return err
  const e = err as { message?: string; code?: string; status?: number }
  if (e.code === '42501' && !e.message) return 'Bu işlem için yetkiniz yok.'
  if (e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError')) {
    return 'Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.'
  }
  if (e.message === 'Invalid login credentials') return 'E-posta veya parola hatalı.'
  if (e.message?.includes('Invalid TOTP code') || e.message?.includes('invalid code')) return 'Doğrulama kodu hatalı veya süresi dolmuş.'
  return e.message || 'Beklenmeyen bir hata oluştu.'
}

/** PostgREST yetki hatası mı? (Oturum süresi dolmuş olabilir.) */
export function isAuthError(err: unknown): boolean {
  const e = err as { code?: string; status?: number } | null
  return e?.code === '42501' || e?.status === 401 || e?.status === 403
}
