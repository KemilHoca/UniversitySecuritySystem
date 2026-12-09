// Simülatörün ortak tipleri. Kod isimleri İngilizce; sunucuyla konuşulan alan
// adları (ör. olay_kimligi) veritabanı/Edge Function sözleşmesi gereği Türkçedir.

export type Campus = 'kuzey' | 'guney'
export type Direction = 'giris' | 'cikis'
export type GateKind = 'turnike' | 'bariyer'

export interface BarrierConfig {
  kod: string
  yon: Direction
}

export interface ControllerConfig {
  kod: string
  kampusGirisi: Campus
  anahtarDegiskeni: string
  turnikeler: string[]
  bariyerler: BarrierConfig[]
}

/** Sunucunun erişim kararı (erisim_karari bileşik tipi). */
export interface AccessDecision {
  erisim_kaydi_id: string
  sonuc: 'izin' | 'ret'
  ret_nedeni: string | null
  kullanici_adi: string | null
  tekrar: boolean
}

export interface GateCommand {
  komut_id: string
  kapi_kodu: string
  kapi_turu: GateKind
  yon: Direction
  olusturma_zamani: string
}

/** Çevrimdışıyken yerelde tutulan ve bağlantı gelince aktarılan olay. */
export interface OfflineEvent {
  olay_kimligi: string
  olay_zamani: string
  kapi_kodu: string
  yon: Direction
  /** Olay bağlantı kesikken mi oluştu? */
  cevrimdisi: boolean
  ziyaretci?: {
    ad: string
    soyad: string
    kurum_adi?: string
    gelis_nedeni: 'ziyaret' | 'gorevli_teknik' | 'teslimat' | 'diger'
    neden_detayi: string
    ziyaret_edilen_kisi?: string
    ziyaret_edilen_birim?: string
  }
}

export type LogLevel = 'bilgi' | 'izin' | 'ret' | 'uyari' | 'hata'

export interface LogEntry {
  zaman: string
  denetleyici: string
  seviye: LogLevel
  mesaj: string
}
