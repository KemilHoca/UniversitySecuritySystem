// YALNIZCA YEREL geliştirme kurulumu: yerel Supabase yığınından denetleyici
// anahtarlarını üretir ve simulator/.env dosyasını yazar. Anahtarlar ekrana
// yazdırılmaz. Bulut demo projesinde bu betik ÇALIŞMAZ (adres kontrolü);
// orada anahtarlar yönetici panelinden (Terminaller → Yeni anahtar üret) alınır.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const simRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = join(simRoot, '..')

const env = Object.fromEntries(
  execSync('npx -y supabase@latest status -o env', { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)

const apiUrl = env.API_URL ?? ''
const host = new URL(apiUrl).hostname
if (!['127.0.0.1', 'localhost'].includes(host)) {
  console.error('Bu betik yalnızca yerel Supabase yığını için çalışır. Bulut projesinde yönetici panelini kullanın.')
  process.exit(1)
}
const serviceKey = env.SERVICE_ROLE_KEY
if (!serviceKey) {
  console.error('Yerel service_role anahtarı bulunamadı. `npx supabase start` çalışıyor mu?')
  process.exit(1)
}

async function createKey(code: string): Promise<string> {
  const res = await fetch(`${apiUrl}/rest/v1/rpc/denetleyici_anahtari_olustur_sunucu`, {
    method: 'POST',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_kod: code }),
  })
  if (!res.ok) throw new Error(`${code} anahtarı üretilemedi (${res.status}): ${await res.text()}`)
  return (await res.json()) as string
}

const north = await createKey('KUZEY_DENETLEYICI')
const south = await createKey('GUNEY_DENETLEYICI')
writeFileSync(
  join(simRoot, '.env'),
  [
    '# Yerel kurulum betiği tarafından üretildi. Commit etmeyin.',
    `SIMULATOR_FUNCTIONS_URL=${apiUrl}/functions/v1`,
    `KUZEY_DENETLEYICI_ANAHTARI=${north}`,
    `GUNEY_DENETLEYICI_ANAHTARI=${south}`,
    'SIMULATOR_PORT=5180',
    '',
  ].join('\n'),
)
console.log('simulator/.env yazıldı (Kuzey ve Güney denetleyici anahtarları üretildi; eski anahtarlar geçersiz oldu).')
console.log('Başlatmak için: npm start  →  http://127.0.0.1:5180')
