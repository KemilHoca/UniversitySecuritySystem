// Donanım adaptör sınırı. Denetleyici mantığı yalnızca bu arayüzleri bilir; ilk
// sürümde simülasyon uygulaması kullanılır. Gelecekte ESP32/Arduino (C/C++) veya
// Raspberry Pi (Python) tabanlı bir kapı kartı aynı sözleşmeyi (ör. seri port /
// MQTT / HTTP üzerinden) uygulayan bir adaptörle bağlanabilir.
//
// ÖNEMLİ: Fiziksel manuel açma düğmesi ve acil çıkış bu yazılıma BAĞIMLI
// OLMAMALIDIR. Gerçek kurulumda kulübedeki düğme kapı kartını doğrudan (kablolu)
// tetikler; yazılım yalnızca olayı haber alır ve kayda geçirir. Simülasyonda bu
// davranış `pressPhysicalButton` ile temsil edilir.
import { EventEmitter } from 'node:events'
import type { Direction, GateKind } from '../types.ts'

export type GateState = 'kapali' | 'acik'

export interface GateStatus {
  code: string
  kind: GateKind
  state: GateState
  lastOpenedAt: string | null
  lastDirection: Direction | null
  openedBy: 'sunucu_karari' | 'terminal_komutu' | 'fiziksel_dugme' | null
}

export interface GateHardware {
  /** Kapının yerel olay kaydı tutup tutamadığı (çevrimdışı aktarım için gerekli). */
  readonly supportsLocalLog: boolean
  open(code: string, direction: Direction, by: NonNullable<GateStatus['openedBy']>): Promise<void>
  status(): GateStatus[]
  /** Fiziksel (kablolu) manuel düğmeye basıldığında çağrılır. */
  onPhysicalButton(listener: (code: string, direction: Direction) => void): void
}

/** Bellek içi simülasyon: kapı açılır, birkaç saniye sonra kendiliğinden kapanır. */
export class SimulatedGateHardware extends EventEmitter implements GateHardware {
  readonly supportsLocalLog = true
  private gates = new Map<string, GateStatus>()
  private timers = new Map<string, NodeJS.Timeout>()

  constructor(turnstiles: string[], barriers: string[], private readonly openMs = 4000) {
    super()
    for (const code of turnstiles) this.gates.set(code, { code, kind: 'turnike', state: 'kapali', lastOpenedAt: null, lastDirection: null, openedBy: null })
    for (const code of barriers) this.gates.set(code, { code, kind: 'bariyer', state: 'kapali', lastOpenedAt: null, lastDirection: null, openedBy: null })
  }

  async open(code: string, direction: Direction, by: NonNullable<GateStatus['openedBy']>): Promise<void> {
    const gate = this.gates.get(code)
    if (!gate) throw new Error(`Bilinmeyen kapı: ${code}`)
    gate.state = 'acik'
    gate.lastOpenedAt = new Date().toISOString()
    gate.lastDirection = direction
    gate.openedBy = by
    this.emit('degisti', gate)
    clearTimeout(this.timers.get(code))
    this.timers.set(code, setTimeout(() => {
      gate.state = 'kapali'
      this.emit('degisti', gate)
    }, this.openMs))
  }

  status(): GateStatus[] {
    return [...this.gates.values()]
  }

  onPhysicalButton(listener: (code: string, direction: Direction) => void): void {
    this.on('fiziksel_dugme', listener)
  }

  /** Simülasyon: kulübedeki kablolu düğme. Kapı yazılım kararından bağımsız açılır. */
  pressPhysicalButton(code: string, direction: Direction): void {
    void this.open(code, direction, 'fiziksel_dugme')
    this.emit('fiziksel_dugme', code, direction)
  }

  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t)
  }
}
