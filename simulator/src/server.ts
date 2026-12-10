// Simülatör sunucusu: Kuzey ve Güney denetleyicilerini çalıştırır ve yerel bir
// kontrol arayüzü sunar (http://127.0.0.1:5180). Denetleyici anahtarlarını
// tuttuğu için YALNIZCA yerel ağ arayüzüne (127.0.0.1) bağlanır ve internete
// yayınlanmaz.
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { CentralClient } from './central/CentralClient.ts'
import { Controller } from './controller/Controller.ts'
import { SimulatedGateHardware } from './hardware/GateHardware.ts'
import { SimulatedAnprReader } from './hardware/PlateReader.ts'
import { OfflineQueue } from './offline/OfflineQueue.ts'
import type { ControllerConfig, Direction, OfflineEvent } from './types.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// `--ortam bulut` → simulator/.env.bulut ve ayrı çevrimdışı kuyruk klasörü (.veri-bulut).
// Böylece yerel yığında biriken olaylar asla bulut projesine aktarılmaz.
const ortamIndex = process.argv.indexOf('--ortam')
const ortam = ortamIndex > -1 ? (process.argv[ortamIndex + 1] ?? '') : ''
if (ortam && !/^[a-z]+$/.test(ortam)) {
  console.error('Geçersiz --ortam değeri (yalnızca küçük harf).')
  process.exit(1)
}
const envFile = ortam ? `.env.${ortam}` : '.env'
const queueDir = ortam ? `.veri-${ortam}` : '.veri'
try {
  process.loadEnvFile(join(root, envFile))
} catch {
  /* .env yoksa ortam değişkenleri kullanılır */
}

const functionsUrl = process.env.SIMULATOR_FUNCTIONS_URL ?? ''
const port = Number(process.env.SIMULATOR_PORT ?? 5180)
const inventory = JSON.parse(readFileSync(join(root, 'config', 'envanter.json'), 'utf8')) as { denetleyiciler: ControllerConfig[] }

interface Unit {
  controller: Controller | null
  hardware: SimulatedGateHardware
  anpr: SimulatedAnprReader
  config: ControllerConfig
  error?: string
}

const units = new Map<string, Unit>()
for (const config of inventory.denetleyiciler) {
  const hardware = new SimulatedGateHardware(config.turnikeler, config.bariyerler.map((b) => b.kod))
  const anpr = new SimulatedAnprReader()
  const key = process.env[config.anahtarDegiskeni] ?? ''
  if (!functionsUrl || !key) {
    units.set(config.kod, { controller: null, hardware, anpr, config, error: `${config.anahtarDegiskeni} veya SIMULATOR_FUNCTIONS_URL tanımlı değil (simulator/.env).` })
    continue
  }
  const controller = new Controller(config, new CentralClient(functionsUrl, config.kod, key), hardware, new OfflineQueue(join(root, queueDir, `${config.kod}.json`)), anpr)
  controller.start()
  units.set(config.kod, { controller, hardware, anpr, config })
}

// ---------------------------------------------------------------- canlı olaylar (SSE)
const clients = new Set<ServerResponse>()
const broadcast = (event: string, data: unknown) => {
  for (const c of clients) c.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}
for (const u of units.values()) {
  u.hardware.on('degisti', () => broadcast('durum', snapshot()))
  u.controller?.on('durum', () => broadcast('durum', snapshot()))
  u.controller?.on('log', (entry) => broadcast('log', entry))
}

function snapshot() {
  return [...units.values()].map((u) => ({
    kod: u.config.kod,
    kampusGirisi: u.config.kampusGirisi,
    hata: u.error ?? null,
    cevrimici: u.controller?.online ?? false,
    agKesik: u.controller?.central.networkDown ?? false,
    kuyruk: u.controller?.queue.size ?? 0,
    turnikeler: u.config.turnikeler,
    bariyerler: u.config.bariyerler,
    kapilar: u.hardware.status(),
  }))
}

// ---------------------------------------------------------------- HTTP
async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    return {}
  }
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

function unit(code: unknown): Controller {
  const u = units.get(String(code))
  if (!u) throw new Error('Denetleyici bulunamadı.')
  if (!u.controller) throw new Error(u.error ?? 'Denetleyici yapılandırılmamış.')
  return u.controller
}

const staticFiles: Record<string, string> = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css' }
const types: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' }

// Güvenlik paneli (Vercel) yalnızca /api/saglik ile "simülatör çalışıyor mu?" sorusunu
// sorabilir; bu yanıtta anahtar, log veya kişi bilgisi yoktur. Diğer tüm uç noktalar
// yalnızca simülatörün kendi sayfasından kullanılabilir.
const panelOrigins = new Set(
  (process.env.SIMULATOR_PANEL_KOKENLERI ?? 'https://kampus-guvenlik-demo.vercel.app,http://localhost:5173,http://localhost:4173')
    .split(',').map((o) => o.trim()).filter(Boolean),
)
const selfHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`])
const selfOrigins = new Set([...selfHosts].map((h) => `http://${h}`))

function healthCors(req: IncomingMessage): Record<string, string> {
  const origin = req.headers.origin
  if (!origin || !panelOrigins.has(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET',
    'Access-Control-Allow-Private-Network': 'true',
    Vary: 'Origin',
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  try {
    // DNS yeniden bağlama (rebinding) saldırısına karşı yalnızca yerel Host kabul edilir.
    if (!selfHosts.has(String(req.headers.host ?? ''))) return json(res, 421, { hata: 'Geçersiz Host.' })

    if (url.pathname === '/api/saglik') {
      const cors = healthCors(req)
      if (req.method === 'OPTIONS') {
        res.writeHead(Object.keys(cors).length ? 204 : 403, cors)
        return res.end()
      }
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors })
        return res.end(JSON.stringify({ calisiyor: true, ortam: ortam || 'yerel', merkez_tanimli: Boolean(functionsUrl) }))
      }
    }

    // Başka sitelerden gelen istekler (CSRF) reddedilir; tarayıcı Origin başlığını gönderir.
    const origin = req.headers.origin
    if (origin && !selfOrigins.has(origin)) return json(res, 403, { hata: 'Bu işlem yalnızca simülatör sayfasından yapılabilir.' })
    if (req.method === 'POST' && !String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      return json(res, 415, { hata: 'İçerik türü application/json olmalıdır.' })
    }

    if (req.method === 'GET' && staticFiles[url.pathname]) {
      const file = staticFiles[url.pathname]
      res.writeHead(200, { 'Content-Type': types[file.split('.').pop()!], 'Cache-Control': 'no-store' })
      return res.end(readFileSync(join(root, 'public', file)))
    }
    if (req.method === 'GET' && url.pathname === '/api/durum') {
      const logs = [...units.values()].flatMap((u) => u.controller?.logs ?? []).sort((a, b) => b.zaman.localeCompare(a.zaman)).slice(0, 200)
      return json(res, 200, { denetleyiciler: snapshot(), loglar: logs, merkez: functionsUrl })
    }
    if (req.method === 'GET' && url.pathname === '/api/olaylar') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
      res.write('retry: 2000\n\n')
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return
    }
    if (req.method !== 'POST') return json(res, 404, { hata: 'Bulunamadı.' })

    const b = await body(req)
    switch (url.pathname) {
      case '/api/kart':
        return json(res, 200, await unit(b.denetleyici).scanCard(String(b.okuyucu), String(b.uid ?? '')))
      case '/api/qr':
        return json(res, 200, await unit(b.denetleyici).scanQr(String(b.okuyucu), String(b.icerik ?? '')))
      case '/api/challenge': {
        const ch = await unit(b.denetleyici).requestChallenge(String(b.okuyucu))
        const resim = await QRCode.toDataURL(ch.qr_icerigi, { margin: 1, width: 220 })
        return json(res, 200, { ...ch, resim })
      }
      case '/api/plaka': {
        const u = units.get(String(b.denetleyici))
        if (!u?.controller) throw new Error(u?.error ?? 'Denetleyici bulunamadı.')
        const r = await u.controller.readPlate(String(b.bariyer), String(b.plaka ?? ''), Number(b.guven ?? 90), 'SIMULE-ANPR')
        return json(res, 200, r)
      }
      case '/api/ag':
        unit(b.denetleyici).setNetworkDown(Boolean(b.kesik))
        broadcast('durum', snapshot())
        return json(res, 200, { tamam: true })
      case '/api/fiziksel':
        return json(res, 200, await unit(b.denetleyici).physicalOpen(String(b.kapi), String(b.yon) as Direction, (b.ziyaretci as OfflineEvent['ziyaretci']) ?? undefined))
      case '/api/aktar':
        return json(res, 200, await unit(b.denetleyici).flushQueue())
      default:
        return json(res, 404, { hata: 'Bulunamadı.' })
    }
  } catch (e) {
    return json(res, 400, { hata: (e as Error).message })
  }
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Simülatör: http://127.0.0.1:${port}  (merkez: ${functionsUrl || 'TANIMSIZ'})`)
  for (const u of units.values()) if (u.error) console.warn(`[${u.config.kod}] ${u.error}`)
})
