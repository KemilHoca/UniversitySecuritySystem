// Merkez (Supabase Edge Function `cihaz-gecidi`) istemcisi.
// Ağ kesintisi simülasyonu: `networkDown = true` iken hiçbir istek gönderilmez ve
// istekler gerçek bir bağlantı hatası gibi başarısız olur.

export class CentralUnavailableError extends Error {
  constructor(message = 'Merkez sunucuya ulaşılamıyor.') {
    super(message)
    this.name = 'CentralUnavailableError'
  }
}

export class CentralRejectedError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'CentralRejectedError'
    this.status = status
  }
}

export class CentralClient {
  networkDown = false

  constructor(
    private readonly functionsUrl: string,
    private readonly controllerCode: string,
    private readonly controllerKey: string,
    private readonly timeoutMs = 4000,
  ) {}

  async call<T>(islem: string, body: Record<string, unknown> = {}): Promise<T> {
    if (this.networkDown) throw new CentralUnavailableError('Ağ bağlantısı kesik (simülasyon).')
    let res: Response
    try {
      res = await fetch(`${this.functionsUrl}/cihaz-gecidi`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-controller-code': this.controllerCode,
          'x-controller-key': this.controllerKey,
        },
        body: JSON.stringify({ islem, ...body }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (e) {
      throw new CentralUnavailableError(e instanceof Error && e.name === 'TimeoutError' ? 'Merkez sunucu zaman aşımı.' : 'Merkez sunucuya ulaşılamıyor.')
    }
    const data = (await res.json().catch(() => ({}))) as { hata?: string }
    if (res.status >= 500) throw new CentralUnavailableError(data.hata ?? `Sunucu hatası (${res.status}).`)
    if (!res.ok) throw new CentralRejectedError(res.status, data.hata ?? `İstek reddedildi (${res.status}).`)
    return data as T
  }
}
