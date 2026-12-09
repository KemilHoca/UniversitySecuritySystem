import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `vite preview`, Vercel'deki güvenlik başlıklarının aynısını uygular; böylece
// CSP vb. yayından önce yerelde denenebilir. Tek kaynak: vercel.json.
interface VercelHeaderRule {
  source: string
  headers: { key: string; value: string }[]
}
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf-8')) as { headers: VercelHeaderRule[] }
const securityHeaders = Object.fromEntries(
  (vercel.headers.find((rule) => rule.source === '/(.*)')?.headers ?? [])
    .filter((h) => h.key !== 'Strict-Transport-Security')
    .map((h) => [h.key, h.value]),
)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: { chunkSizeWarningLimit: 600 },
  preview: { port: 4173, strictPort: true, headers: securityHeaders },
})
