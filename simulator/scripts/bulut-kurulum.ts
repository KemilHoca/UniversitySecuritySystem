// BULUT demo projesi için simülatör kurulumu: bağlı (linked) Supabase projesinde
// Kuzey ve Güney denetleyici anahtarlarını yeniden üretir ve simulator/.env.bulut
// dosyasını yazar. Anahtarlar ekrana yazdırılmaz; veritabanında yalnızca SHA-256
// özetleri tutulur. service_role anahtarı KULLANILMAZ: işlem, Supabase CLI'nin
// yönetim API'si üzerinden veritabanı sahibi rolüyle yapılır (CLI girişi gerekir).
//
// DİKKAT: Çalıştırıldığında bulut projesindeki eski denetleyici anahtarları
// geçersiz olur. Bu yüzden açık onay ister:  npm run kurulum:bulut -- --onay
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const simRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = join(simRoot, '..')

if (!process.argv.includes('--onay')) {
  console.error('Bu işlem bulut projesindeki denetleyici anahtarlarını yeniler (eskiler geçersiz olur).')
  console.error('Devam etmek için:  npm run kurulum:bulut -- --onay')
  process.exit(1)
}

// Windows'ta npx.cmd yalnızca kabuk üzerinden çalışır; argümanlar betiğin kendi sabitleridir.
function supabase(args: string[]): string {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  return execFileSync(npx, ['-y', 'supabase@latest', ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  })
}

const projectsOut = supabase(['projects', 'list', '-o', 'json'])
const linkedRef = (() => {
  try {
    const list = JSON.parse(projectsOut) as { ref?: string; id?: string; linked?: boolean }[]
    const linked = list.find((p) => p.linked)
    return linked?.ref ?? linked?.id ?? ''
  } catch {
    return ''
  }
})()
if (!/^[a-z0-9]{20}$/.test(linkedRef)) {
  console.error('Bağlı bulut projesi bulunamadı. Önce:  npx supabase link --project-ref <ref>')
  process.exit(1)
}

function createKey(code: string): string {
  // SQL dosya üzerinden verilir (Windows kabuğu argümanı bölmesin diye).
  const dir = mkdtempSync(join(tmpdir(), 'uss-kurulum-'))
  const sqlFile = join(dir, 'anahtar.sql')
  writeFileSync(sqlFile, `select public.denetleyici_anahtari_olustur_sunucu('${code}') as anahtar;\n`)
  let out: string
  try {
    out = supabase(['db', 'query', '--remote', '--yes', '-o', 'json', '--file', process.platform === 'win32' ? `"${sqlFile}"` : sqlFile])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  const parsed = JSON.parse(out) as { rows?: { anahtar?: string }[] } | { anahtar?: string }[]
  const rows = Array.isArray(parsed) ? parsed : (parsed.rows ?? [])
  const key = rows[0]?.anahtar ?? ''
  if (!/^uss_dk_[0-9a-f]{64}$/.test(key)) throw new Error(`${code} anahtarı üretilemedi.`)
  return key
}

const north = createKey('KUZEY_DENETLEYICI')
const south = createKey('GUNEY_DENETLEYICI')
writeFileSync(
  join(simRoot, '.env.bulut'),
  [
    '# Bulut kurulum betiği tarafından üretildi. Commit etmeyin.',
    `SIMULATOR_FUNCTIONS_URL=https://${linkedRef}.supabase.co/functions/v1`,
    `KUZEY_DENETLEYICI_ANAHTARI=${north}`,
    `GUNEY_DENETLEYICI_ANAHTARI=${south}`,
    'SIMULATOR_PORT=5181',
    '',
  ].join('\n'),
)
console.log(`simulator/.env.bulut yazıldı (proje: ${linkedRef}; Kuzey ve Güney anahtarları yenilendi).`)
console.log('Başlatmak için: npm run start:bulut  →  http://127.0.0.1:5181')
