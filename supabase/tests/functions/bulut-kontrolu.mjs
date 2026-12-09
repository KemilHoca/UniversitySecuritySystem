// Bulut demo projesine karşı uçtan uca kontroller (yalnızca sahte demo hesapları).
// Ön koşullar:
//   * apps/web/.env.bulut.local  (bulut adresi + yayınlanabilir anahtar; gizli anahtar YOK)
//   * Bulut simülatörü çalışıyor:  npm --prefix simulator run start:bulut  (port 5181)
// Çalıştırma:  node supabase/tests/functions/bulut-kontrolu.mjs
// Not: Erişim/denetim kayıtları değiştirilemez olduğundan bu test aktif demo
// dönemine birkaç kayıt ve bir şüpheli geçiş uyarısı ekler.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const require = createRequire(`${repo}/apps/web/package.json`)
const { createClient } = require('@supabase/supabase-js')

const env = Object.fromEntries(readFileSync(`${repo}/apps/web/.env.bulut.local`, 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const URL_ = env.VITE_SUPABASE_URL, KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY
const PW = 'Demo.Kampus2026'
const SIM = process.env.SIMULATOR_URL ?? 'http://127.0.0.1:5181'
let pass = 0, fail = 0
const ok = (c, m, extra = '') => { c ? pass++ : fail++; console.log(`${c ? '  ✔' : '  ✘'} ${m}${extra ? ' — ' + extra : ''}`) }
const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
async function login(email) { const c = client(); const r = await c.auth.signInWithPassword({ email, password: PW }); return { c, r } }
const sim = async (path, body) => (await fetch(SIM + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

console.log('Anonim erişim')
{
  const c = client()
  for (const t of ['kullanicilar', 'kartlar', 'erisim_kayitlari', 'denetim_kayitlari', 'araclar', 'ziyaretciler']) {
    const { data, error } = await c.from(t).select('*').limit(1)
    ok(error || (data ?? []).length === 0, `anonim ${t} okuyamaz`, error?.code ?? `${data.length} satır`)
  }
  const r = await c.rpc('qr_kodu_olustur')
  ok(!!r.error, 'anonim QR üretemez', r.error?.code)
}

console.log('Pasif hesap')
{
  const { r } = await login('ogrenci3@demo-kampus.test')
  ok(r.error?.code === 'user_banned', 'pasif hesap oturum açamaz (user_banned)', r.error?.message)
}

console.log('Öğrenci (ogrenci1)')
{
  const { c, r } = await login('ogrenci1@demo-kampus.test')
  ok(!r.error, 'öğrenci giriş yapar', r.error?.message)
  const me = r.data.user.id
  const u = await c.from('kullanicilar').select('kullanici_id')
  ok(!u.error && u.data.every((x) => x.kullanici_id === me), 'yalnızca kendi kullanıcı satırını görür', `${u.data?.length} satır`)
  const g = await c.from('guvenlik_personeli').select('*')
  ok(g.error || g.data.length === 0, 'güvenlik personeli tablosunu göremez')
  const e = await c.from('erisim_kayitlari').select('kullanici_id')
  ok(e.error || e.data.every((x) => x.kullanici_id === me), 'erişim kayıtlarında başkasını göremez', e.error?.code ?? `${e.data.length} satır`)
  const h = await c.rpc('gecis_gecmisim', { p_limit: 5 })
  ok(!h.error && h.data.length > 0, 'geçiş geçmişini okur', `${h.data?.length} kayıt, son: ${h.data?.[0]?.nokta_kodu} ${h.data?.[0]?.sonuc}`)
  const ins = await c.from('erisim_kayitlari').insert({ sonuc: 'izin' })
  ok(!!ins.error, 'erişim kaydı ekleyemez', ins.error?.code)

  // Akış 1: uygulama QR'si → simülatör çıkış okuyucusu (çıkış saatten bağımsız serbest)
  const q = await c.rpc('qr_kodu_olustur')
  const token = q.data?.[0]?.belirtec
  ok(/^USS1:[0-9a-f]{48}$/.test(token ?? ''), 'dinamik QR üretilir (kişisel veri içermez)')
  const s1 = await sim('/api/qr', { denetleyici: 'KUZEY_DENETLEYICI', okuyucu: 'K-T1-IC', icerik: token })
  ok(s1.outcome === 'izin', 'QR çıkış okuyucusunda kabul edilir', s1.message)
  const s2 = await sim('/api/qr', { denetleyici: 'KUZEY_DENETLEYICI', okuyucu: 'K-T1-IC', icerik: token })
  ok(s2.outcome === 'ret' && s2.decision?.ret_nedeni === 'qr_tekrar_kullanim', 'aynı QR ikinci kez reddedilir', s2.message)
  const s3 = await sim('/api/qr', { denetleyici: 'KUZEY_DENETLEYICI', okuyucu: 'K-T2-DIS', icerik: (await c.rpc('qr_kodu_olustur')).data[0].belirtec })
  ok(s3.outcome === 'ret' && s3.decision?.ret_nedeni === 'kapali_saat', 'giriş okuyucusunda saat kuralı uygulanır (şu an kapalı saat)', s3.message)

  // Akış 2: turnike QR'si → mobil yanıt → merkez komutu
  const ch = await sim('/api/challenge', { denetleyici: 'GUNEY_DENETLEYICI', okuyucu: 'G-T2-IC' })
  ok(/^USSC1:/.test(ch.qr_icerigi ?? ''), 'turnike challenge QR üretir')
  const y = await c.rpc('qr_challenge_yanitla', { p_qr_icerigi: ch.qr_icerigi })
  ok(!y.error && y.data?.sonuc === 'izin', 'mobil uygulama challenge\'ı yanıtlar', y.error?.message ?? y.data?.sonuc)
  const y2 = await c.rpc('qr_challenge_yanitla', { p_qr_icerigi: ch.qr_icerigi })
  ok(y2.error || y2.data?.sonuc === 'ret', 'aynı challenge tekrar kullanılamaz', y2.error?.message ?? y2.data?.ret_nedeni)
  let opened = false
  for (let i = 0; i < 10 && !opened; i++) {
    await sleep(1000)
    const st = await (await fetch(SIM + '/api/durum')).json().catch(() => null)
    opened = (st?.loglar ?? []).some((l) => JSON.stringify(l).includes('G-T2') && JSON.stringify(l).includes('Merkez açma komutu'))
  }
  ok(opened, 'merkez komutu simülatörde G-T2 turnikesini açar')
  await c.auth.signOut()
}

console.log('Güvenlik (eşleştirilmemiş tarayıcı)')
{
  const { c, r } = await login('guvenlik1@demo-kampus.test')
  ok(!r.error, 'güvenlik görevlisi parola ile kimlik doğrular', r.error?.message)
  const res = await fetch(`${URL_}/functions/v1/panel-oturumu`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${r.data.session.access_token}`, 'content-type': 'application/json' }, body: '{}' })
  const txt = await res.text()
  ok(res.status >= 400, 'terminal imzası olmadan panel oturumu açılamaz', `${res.status} ${txt.slice(0, 90)}`)
  const e = await c.from('erisim_kayitlari').select('sira_no').limit(1)
  ok(e.error || e.data.length === 0, 'panel oturumu yokken erişim kayıtlarını okuyamaz', e.error?.code ?? `${e.data.length} satır`)
  const k = await c.rpc('acik_ziyaretleri_ara', { p_arama: 'a' })
  ok(!!k.error, 'panel oturumu yokken ziyaretçi araması yapamaz', k.error?.code ?? k.error?.message)
  await c.auth.signOut()
}

console.log('Yönetici (yalnızca parola, MFA yok → aal1)')
{
  const { c, r } = await login('yonetici@demo-kampus.test')
  ok(!r.error, 'yönetici parola adımını geçer', r.error?.message)
  const aal = await c.auth.mfa.getAuthenticatorAssuranceLevel()
  console.log('    bilgi: MFA durumu', aal.data?.currentLevel + '→' + aal.data?.nextLevel, '(aal2 için kayıt gerekir)'); ok(aal.data?.currentLevel === 'aal1', 'parola tek başına aal1 verir', `${aal.data?.currentLevel}→${aal.data?.nextLevel}`)
  const u = await c.from('kullanicilar').select('kullanici_id')
  ok(u.error || u.data.length <= 1, 'aal1 ile kullanıcı listesini okuyamaz', u.error?.code ?? `${u.data.length} satır`)
  const res = await fetch(`${URL_}/functions/v1/kullanici-yonet`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${r.data.session.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ eylem: 'onizle', satirlar: [] }) })
  ok(res.status >= 400, 'aal1 ile kullanıcı yönetimi fonksiyonu reddeder', String(res.status))
  await c.auth.signOut()
}

console.log('Şüpheli geçiş uyarısı (3 bilinmeyen kart / 20 sn)')
{
  const sonuc = []
  for (let i = 0; i < 3; i++) sonuc.push((await sim('/api/kart', { denetleyici: 'GUNEY_DENETLEYICI', okuyucu: 'G-T4-DIS', uid: 'FFFF0001' })).outcome)
  ok(sonuc.every((x) => x === 'ret'), 'bilinmeyen kart 3 kez reddedilir', sonuc.join(','))
  console.log('    (uyarı kaydı veritabanından ayrıca doğrulanacak)')
}

console.log(`\nSonuç: ${pass} geçti, ${fail} başarısız`)
process.exit(fail ? 1 : 0)
