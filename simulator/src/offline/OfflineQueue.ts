// Çevrimdışı olay kuyruğu (yerel kalıcı dosya). Gerçek donanımda kapı kartının
// yerel belleğine karşılık gelir. Her olayın benzersiz olay_kimligi ve gerçek
// olay_zamani vardır; sunucu tekrar aktarımda idempotenttir. Kuyruktaki bir olay
// yalnızca sunucu "aktarildi" veya "zaten_aktarildi" dediğinde silinir.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { OfflineEvent } from '../types.ts'

export class OfflineQueue {
  private events: OfflineEvent[] = []

  constructor(private readonly file: string) {
    if (existsSync(file)) {
      try {
        this.events = JSON.parse(readFileSync(file, 'utf8')) as OfflineEvent[]
      } catch {
        this.events = []
      }
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(this.events, null, 2))
    renameSync(tmp, this.file) // atomik değişim: yarım yazılmış dosya kalmaz
  }

  add(event: OfflineEvent): void {
    this.events.push(event)
    this.persist()
  }

  all(): OfflineEvent[] {
    return [...this.events]
  }

  remove(ids: Set<string>): void {
    this.events = this.events.filter((e) => !ids.has(e.olay_kimligi))
    this.persist()
  }

  get size(): number {
    return this.events.length
  }
}
