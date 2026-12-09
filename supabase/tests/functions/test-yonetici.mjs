// Otomatik testler için YALNIZCA YEREL ayrı bir yönetici hesabı hazırlar.
// Demo yönetici hesabının (yonetici@demo-kampus.test) MFA kaydına dokunulmaz;
// sunum yapan kişinin kendi Authenticator kaydı testler yüzünden bozulmaz.
// Bulut projesinde çalışmaz (adres kontrolü).
import { createHmac } from 'node:crypto'

export const TEST_ADMIN_ID = 'd0000000-0000-4000-8000-0000000000aa'
export const TEST_ADMIN_EMAIL = 'test.yonetici@demo-kampus.test'

export function totp(secret) {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const ctr = Buffer.alloc(8)
  ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = createHmac('sha1', key).update(ctr).digest()
  const o = h[h.length - 1] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}

/** Test yöneticisini oluşturur/aktifleştirir, MFA kaydeder ve aal1 + aal2 belirteçlerini döndürür. */
export async function testAdminTokens(env, password) {
  const api = env.API_URL
  const host = new URL(api).hostname
  if (!['127.0.0.1', 'localhost'].includes(host)) throw new Error('Test yöneticisi yalnızca yerel yığında oluşturulabilir.')
  const service = env.SERVICE_ROLE_KEY
  const key = env.PUBLISHABLE_KEY || env.ANON_KEY
  const svc = (path, init = {}) => fetch(`${api}${path}`, {
    ...init,
    headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })

  await svc('/rest/v1/rpc/demo_auth_kullanicisi_yaz', { method: 'POST', body: JSON.stringify({ p_id: TEST_ADMIN_ID, p_eposta: TEST_ADMIN_EMAIL, p_parola: password }) })
  const existing = await (await svc(`/rest/v1/kullanicilar?select=aktif&kullanici_id=eq.${TEST_ADMIN_ID}`)).json()
  if (existing.length === 0) {
    const r = await svc('/rest/v1/rpc/kullanici_olustur_sunucu', {
      method: 'POST',
      body: JSON.stringify({ p_kullanici_id: TEST_ADMIN_ID, p_eposta: TEST_ADMIN_EMAIL, p_ad: 'Test', p_soyad: 'Yönetici', p_tur: 'yonetici', p_ek: { sicil_no: 'YNT-TEST' }, p_islem_yapan: null, p_kaynak: 'yerel_test' }),
    })
    if (!r.ok) throw new Error(`Test yöneticisi oluşturulamadı: ${await r.text()}`)
  } else if (!existing[0].aktif) {
    await svc(`/rest/v1/kullanicilar?kullanici_id=eq.${TEST_ADMIN_ID}`, { method: 'PATCH', body: JSON.stringify({ aktif: true, pasif_tarihi: null }) })
  }

  const call = async (path, body, token) => {
    const res = await fetch(`${api}${path}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    })
    return res.json()
  }
  const aal1 = (await call('/auth/v1/token?grant_type=password', { email: TEST_ADMIN_EMAIL, password })).access_token
  // Önceki test çalıştırmalarından kalan faktörler (yalnızca test hesabının) temizlenir.
  const user = await (await fetch(`${api}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${aal1}` } })).json()
  for (const f of user.factors ?? []) {
    await svc(`/auth/v1/admin/users/${TEST_ADMIN_ID}/factors/${f.id}`, { method: 'DELETE' })
  }
  const enroll = await call('/auth/v1/factors', { factor_type: 'totp', friendly_name: `test-${Date.now()}` }, aal1)
  const challenge = await call(`/auth/v1/factors/${enroll.id}/challenge`, {}, aal1)
  const verified = await call(`/auth/v1/factors/${enroll.id}/verify`, { challenge_id: challenge.id, code: totp(enroll.totp.secret) }, aal1)
  if (!verified.access_token) throw new Error(`Test yöneticisi MFA doğrulanamadı: ${JSON.stringify(verified)}`)
  return { aal1, aal2: verified.access_token }
}
