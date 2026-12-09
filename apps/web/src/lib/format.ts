// Türkçe tarih/saat ve etiketler. Veritabanı UTC saklar; gösterim Europe/Istanbul.
export const TIME_ZONE = 'Europe/Istanbul'

const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
const timeFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit' })
const dateFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' })

export const formatDateTime = (v?: string | null) => (v ? dateTimeFmt.format(new Date(v)) : '—')
export const formatTime = (v?: string | null) => (v ? timeFmt.format(new Date(v)) : '—')
export const formatDate = (v?: string | null) => (v ? dateFmt.format(new Date(v)) : '—')

/** İstanbul yerel tarihinin (YYYY-MM-DD) başlangıcını UTC ISO zamanına çevirir. */
export function istanbulDayStartIso(localDate: string): string {
  // Türkiye 2016'dan beri sabit UTC+3 kullanır.
  return new Date(`${localDate}T00:00:00+03:00`).toISOString()
}

export function istanbulToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  return parts // YYYY-MM-DD
}

export function addDays(localDate: string, days: number): string {
  const d = new Date(`${localDate}T12:00:00+03:00`)
  d.setUTCDate(d.getUTCDate() + days)
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** datetime-local girdisi (İstanbul) → ISO */
export const localInputToIso = (v: string) => new Date(`${v}:00+03:00`).toISOString()
/** ISO → datetime-local girdisi (İstanbul) */
export function isoToLocalInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3600_000)
  return d.toISOString().slice(0, 16)
}

export const LABELS = {
  kullanici_turu: { ogrenci: 'Öğrenci', personel: 'Personel', guvenlik: 'Güvenlik', yonetici: 'Yönetici', ziyaretci: 'Ziyaretçi' } as Record<string, string>,
  personel_turu: { akademik: 'Akademik', idari: 'İdari', hizmet: 'Hizmet' } as Record<string, string>,
  kampus_girisi: { kuzey: 'Kuzey', guney: 'Güney' } as Record<string, string>,
  gecis_yonu: { giris: 'Giriş', cikis: 'Çıkış' } as Record<string, string>,
  gecis_turu: { yaya: 'Yaya', arac: 'Araç' } as Record<string, string>,
  erisim_sonucu: { izin: 'İzin', ret: 'Ret' } as Record<string, string>,
  erisim_kaynagi: {
    kart: 'Kart', ziyaretci_karti: 'Ziyaretçi kartı', qr: 'QR', plaka: 'Plaka', manuel: 'Manuel (terminal)', fiziksel_manuel: 'Fiziksel manuel',
  } as Record<string, string>,
  ret_nedeni: {
    bilinmeyen_kart: 'Bilinmeyen kart',
    pasif_kart: 'Pasif kart',
    pasif_kullanici: 'Pasif kullanıcı',
    kapali_saat: 'Kapalı saat',
    arac_izni_yok: 'Araç izni yok',
    bilinmeyen_plaka: 'Kayıtsız plaka',
    qr_gecersiz: 'Geçersiz QR',
    qr_suresi_doldu: 'QR süresi doldu',
    qr_tekrar_kullanim: 'QR tekrar kullanımı',
    qr_rol_kapali: 'QR bu rol için kapalı',
    ziyaret_bulunamadi: 'Açık ziyaret yok',
    nokta_pasif: 'Geçiş noktası pasif',
  } as Record<string, string>,
  gelis_nedeni: { ziyaret: 'Ziyaret', gorevli_teknik: 'Görevli/Teknik İş', teslimat: 'Teslimat', diger: 'Diğer' } as Record<string, string>,
  kart_durumu: { aktif: 'Aktif', kayip: 'Kayıp', hasarli: 'Hasarlı', degistirildi: 'Değiştirildi', iptal: 'İptal' } as Record<string, string>,
  bariyer_islevi: { giris: 'Giriş', cikis: 'Çıkış', cift_yonlu: 'Çift yönlü', bilinmiyor: 'Bilinmiyor' } as Record<string, string>,
  baglanti_durumu: { cevrimici: 'Çevrimiçi', cevrimdisi: 'Çevrimdışı', bilinmiyor: 'Bilinmiyor' } as Record<string, string>,
}

export const label = (group: keyof typeof LABELS, value?: string | null) => (value ? LABELS[group][value] ?? value : '—')

export const GUNLER = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
