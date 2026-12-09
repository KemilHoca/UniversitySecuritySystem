// Plaka okuma adaptör sınırı. Kampüste plaka tanıma (ANPR/LPR) cihazı olduğu
// VARSAYILMAZ: ilk sürümde plaka güvenlik terminalinde elle girilir (web paneli).
// Bu arayüz, gelecekte bir ANPR kamerasının denetleyiciye bağlanabilmesi içindir.
// Simülatördeki "otomatik okuma" yalnızca bu yolun çalıştığını göstermek içindir.

export interface PlateReading {
  plate: string
  confidence: number | null // 0–100; manuel girişte null
  source: string // cihaz/model bilgisi
}

export interface PlateReader {
  readonly kind: 'manuel' | 'otomatik'
  onReading(listener: (barrierCode: string, reading: PlateReading) => void): void
}

/** Simüle ANPR kamerası: testte/arayüzde verilen plakayı güven skoruyla bildirir. */
export class SimulatedAnprReader implements PlateReader {
  readonly kind = 'otomatik' as const
  private listeners: ((barrierCode: string, reading: PlateReading) => void)[] = []

  onReading(listener: (barrierCode: string, reading: PlateReading) => void): void {
    this.listeners.push(listener)
  }

  simulate(barrierCode: string, plate: string, confidence = 92.5): void {
    for (const l of this.listeners) l(barrierCode, { plate, confidence, source: 'SIMULE-ANPR' })
  }
}
