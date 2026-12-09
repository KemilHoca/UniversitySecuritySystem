// Türkçe tarih/saat (Europe/Istanbul) ve etiketler.
const TZ = 'Europe/Istanbul'
const dt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const tm = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' })
export const formatDateTime = (v?: string | null) => (v ? dt.format(new Date(v)) : '—')
export const formatTime = (v?: string | null) => (v ? tm.format(new Date(v)) : '—')

export const LABELS: Record<string, Record<string, string>> = {
  kullanici_turu: { ogrenci: 'Öğrenci', personel: 'Personel', guvenlik: 'Güvenlik', yonetici: 'Yönetici' },
  personel_turu: { akademik: 'Akademik personel', idari: 'İdari personel', hizmet: 'Hizmet personeli' },
  kampus_girisi: { kuzey: 'Kuzey', guney: 'Güney' },
  gecis_yonu: { giris: 'Giriş', cikis: 'Çıkış' },
  gecis_turu: { yaya: 'Yaya', arac: 'Araç' },
  erisim_kaynagi: { kart: 'Kart', ziyaretci_karti: 'Ziyaretçi kartı', qr: 'QR', plaka: 'Plaka', manuel: 'Güvenlik (manuel)', fiziksel_manuel: 'Fiziksel manuel' },
  kart_durumu: { aktif: 'Aktif', kayip: 'Kayıp', hasarli: 'Hasarlı', degistirildi: 'Değiştirildi', iptal: 'İptal' },
  ret_nedeni: {
    bilinmeyen_kart: 'Bilinmeyen kart', pasif_kart: 'Pasif kart', pasif_kullanici: 'Pasif hesap', kapali_saat: 'Kapalı saat',
    arac_izni_yok: 'Araç izni yok', bilinmeyen_plaka: 'Kayıtsız plaka', qr_gecersiz: 'Geçersiz QR', qr_suresi_doldu: 'QR süresi doldu',
    qr_tekrar_kullanim: 'QR tekrar kullanıldı', qr_rol_kapali: 'QR geçişi kapalı', ziyaret_bulunamadi: 'Açık ziyaret yok', nokta_pasif: 'Geçiş noktası kapalı',
  },
}
export const label = (group: string, v?: string | null) => (v ? LABELS[group]?.[v] ?? v : '—')

export function errorMessage(err: unknown): string {
  const e = err as { message?: string } | null
  if (!e?.message) return 'Beklenmeyen bir hata oluştu.'
  if (e.message === 'Invalid login credentials') return 'E-posta veya parola hatalı.'
  if (/Network request failed|Failed to fetch/i.test(e.message)) return 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.'
  return e.message
}
