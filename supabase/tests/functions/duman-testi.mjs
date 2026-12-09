// Edge Function uçtan uca duman testi (yerel Supabase yığını üzerinde).
// Çalıştırma:  node supabase/tests/functions/duman-testi.mjs
// Gereksinim: `npx supabase start` çalışıyor ve demo seed yüklü olmalı.
// Not: Test, yerel veritabanında kayıt üretir (ör. denetim kaydı, kullanıcı).
// Temiz başlangıç için: npx supabase db reset
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { testAdminTokens } from "./test-yonetici.mjs";

const env = Object.fromEntries(
  execSync("npx -y supabase@latest status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const API = env.API_URL;
const KEY = env.PUBLISHABLE_KEY || env.ANON_KEY;
const PASSWORD = "Demo.Kampus2026";

let passed = 0;
let failed = 0;
function check(condition, name, detail) {
  if (condition) {
    passed++;
    console.log(`  ✔ ${name}`);
  } else {
    failed++;
    console.log(`  ✘ ${name}${detail ? ` — ${JSON.stringify(detail)}` : ""}`);
  }
}

async function call(path, { token, body, headers = {} } = {}) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: JSON.stringify(body ?? {}),
  });
  let data = null;
  try { data = await res.json(); } catch { /* boş yanıt */ }
  return { status: res.status, data };
}

const login = async (email, password = PASSWORD) => {
  const r = await call("/auth/v1/token?grant_type=password", { body: { email, password } });
  if (r.status !== 200) throw new Error(`Giriş başarısız: ${email} (${r.status})`);
  return r.data.access_token;
};
const fn = (name, token, body, headers) => call(`/functions/v1/${name}`, { token, body, headers });
const rpc = (name, token, body) => call(`/rest/v1/rpc/${name}`, { token, body });
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());

// Yönetici adımları ayrı bir yerel test yöneticisiyle yapılır; demo yöneticinin MFA kaydına dokunulmaz.
const adminAal2 = () => testAdminTokens(env, PASSWORD);

console.log("\n1) Rol ve panel erişimi");
const student = await login("ogrenci1@demo-kampus.test");
let r = await fn("panel-oturumu", student, {});
check(r.status === 403, "Öğrenci web paneli oturumu açamaz", r);
const guard = await login("guvenlik1@demo-kampus.test");
r = await fn("panel-oturumu", guard, {});
check(r.status === 403, "Güvenlik görevlisi terminal imzası olmadan (kişisel cihaz) panel açamaz", r);
r = await fn("panel-oturumu", undefined, {});
check(r.status === 401, "Oturumsuz istek reddedilir", r);

// Önceki çalıştırmalardan kalan hatalı parola denemeleri (15 dk kilit) yalnızca yerelde temizlenir.
await fetch(`${API}/rest/v1/parola_denemeleri?kullanici_id=eq.d0000000-0000-4000-8000-000000000004`, {
  method: "DELETE", headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}` },
});
console.log("\n2) Parolamı Değiştir");
r = await fn("parola-degistir", student, { mevcut_parola: "Yanlis.Parola1", yeni_parola: "Yeni.Parola2026" });
check(r.status === 400 && /hatalı/i.test(r.data?.hata), "Hatalı mevcut parola reddedilir", r);
r = await fn("parola-degistir", student, { mevcut_parola: PASSWORD, yeni_parola: "kisa" });
check(r.status === 400, "Zayıf yeni parola reddedilir", r);
r = await fn("parola-degistir", student, { mevcut_parola: PASSWORD, yeni_parola: "Yeni.Parola2026" });
check(r.status === 200, "Öğrenci parolasını değiştirir", r);
const student2 = await login("ogrenci1@demo-kampus.test", "Yeni.Parola2026");
check(!!student2, "Yeni parolayla giriş yapılır");
r = await fn("parola-degistir", student2, { mevcut_parola: "Yeni.Parola2026", yeni_parola: PASSWORD });
check(r.status === 200, "Parola demo değerine geri alınır", r);

console.log("\n3) Yönetici MFA ve panel oturumu");
const { aal1, aal2 } = await adminAal2();
r = await fn("panel-oturumu", aal1, {});
check(r.status === 403, "Yönetici MFA (aal2) olmadan panel açamaz", r);
check(claims(aal2).aal === "aal2", "TOTP doğrulaması aal2 oturumu üretir");
r = await fn("panel-oturumu", aal2, {});
check(r.status === 200, "Yönetici aal2 ile panel oturumu açar", r);
r = await rpc("yonetici_mi", aal2, {});
check(r.data === true, "yonetici_mi() aal2 + panel oturumuyla doğru");

console.log("\n4) Terminal eşleştirme ve güvenlik terminal oturumu");
r = await rpc("terminal_eslestirme_kodu_olustur", aal2, { p_terminal_id: null, p_cihaz_adi: "x" });
check(r.status >= 400, "Geçersiz terminalle kod üretilemez", r);
const terminals = await fetch(`${API}/rest/v1/guvenlik_terminalleri?select=terminal_id,kod`, { headers: { apikey: KEY, Authorization: `Bearer ${aal2}` } }).then((x) => x.json());
const north = terminals.find((t) => t.kod === "KUZEY_TERMINAL");
r = await rpc("terminal_eslestirme_kodu_olustur", aal2, { p_terminal_id: north.terminal_id, p_cihaz_adi: "Duman testi Kuzey PC" });
const pairing = r.data?.[0];
check(r.status === 200 && /^[0-9A-F]{10}$/.test(pairing?.eslestirme_kodu ?? ""), "Yönetici eşleştirme kodu üretir", r);

const keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
r = await fn("terminal-eslestir", undefined, { eslestirme_kodu: "0000000000", acik_anahtar_jwk: publicJwk });
check(r.status === 403, "Yanlış eşleştirme kodu reddedilir", r);
r = await fn("terminal-eslestir", undefined, { eslestirme_kodu: pairing.eslestirme_kodu, acik_anahtar_jwk: publicJwk });
check(r.status === 200 && r.data.terminal_kodu === "KUZEY_TERMINAL", "Kulübe bilgisayarı Kuzey terminaline eşleşir", r);
const deviceId = r.data.terminal_cihaz_id;
r = await fn("terminal-eslestir", undefined, { eslestirme_kodu: pairing.eslestirme_kodu, acik_anahtar_jwk: publicJwk });
check(r.status === 403, "Eşleştirme kodu ikinci kez kullanılamaz", r);

async function signedBody(token, key = keyPair.privateKey, ts = Date.now()) {
  const msg = `${claims(token).session_id}|${deviceId}|${ts}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(msg));
  return { terminal_cihaz_id: deviceId, zaman_damgasi: ts, imza: Buffer.from(sig).toString("base64url") };
}
const guardFresh = await login("guvenlik1@demo-kampus.test");
const otherKey = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
r = await fn("panel-oturumu", guardFresh, await signedBody(guardFresh, otherKey.privateKey));
check(r.status === 403, "Başka anahtarla üretilmiş imza reddedilir", r);
r = await fn("panel-oturumu", guardFresh, await signedBody(guardFresh, keyPair.privateKey, Date.now() - 5 * 60_000));
check(r.status === 403, "Eski zaman damgalı imza reddedilir", r);
r = await fn("panel-oturumu", guardFresh, await signedBody(guardFresh));
check(r.status === 200, "Güvenlik görevlisi eşleştirilmiş terminalden panel açar", r);
r = await rpc("oturum_bilgim", guardFresh, {});
check(r.data?.[0]?.terminal_kodu === "KUZEY_TERMINAL", "Sunucu aktif terminali Kuzey olarak belirler", r.data);
const gates = await fetch(`${API}/rest/v1/turnikeler?select=turnike_id,kod`, { headers: { apikey: KEY, Authorization: `Bearer ${guardFresh}` } }).then((x) => x.json());
const gate = (code) => gates.find((g) => g.kod === code).turnike_id;
r = await rpc("kapi_manuel_ac", guardFresh, { p_turnike_id: gate("K-T1"), p_yon: "giris", p_neden: "gorevli_teknik", p_neden_detayi: "Duman testi" });
check(r.status === 200, "Kuzey terminali K-T1'i manuel açar", r);
r = await rpc("kapi_manuel_ac", guardFresh, { p_turnike_id: gate("G-T1"), p_yon: "giris" });
check(r.status === 403, "Kuzey terminali G-T1'i açamaz", r);
r = await rpc("kapi_manuel_ac", aal2, { p_turnike_id: gate("K-T1"), p_yon: "giris" });
check(r.status === 403, "Yönetici kapı açamaz", r);

console.log("\n5) Kullanıcı oluşturma ve toplu içe aktarma");
const uniq = Date.now().toString().slice(-8);
const rows = [
  { eposta: `yeni${uniq}@demo-kampus.test`, ad: "Deniz", soyad: "Test", kullanici_turu: "öğrenci", ogrenci_no: `99${uniq}`, fakulte: "Mühendislik", bolum: "Yazılım", sinif: "1" },
  { eposta: "ogrenci1@demo-kampus.test", ad: "Kopya", soyad: "Kayit", kullanici_turu: "ogrenci", ogrenci_no: "2024100001", fakulte: "X", bolum: "Y" },
  { eposta: "bozuk-eposta", ad: "", soyad: "Eksik", kullanici_turu: "personel", personel_no: "P1", personel_turu: "uzay" },
];
r = await fn("kullanici-yonet", guardFresh, { islem: "onizle", satirlar: rows });
check(r.status === 403, "Güvenlik görevlisi kullanıcı yönetemez", r);
r = await fn("kullanici-yonet", aal1, { islem: "onizle", satirlar: rows });
check(r.status === 403, "MFA'sız yönetici kullanıcı yönetemez", r);
r = await fn("kullanici-yonet", aal2, { islem: "onizle", satirlar: rows });
const preview = r.data?.sonuclar ?? [];
check(preview[0]?.durum === "gecerli", "Geçerli satır önizlemede geçer", preview[0]);
check(preview[1]?.durum === "hata" && preview[1].hatalar.some((h) => /zaten kayıtlı/.test(h)), "Yinelenen e-posta/numara satır bazında raporlanır", preview[1]);
check(preview[2]?.durum === "hata" && preview[2].hatalar.length >= 3, "Biçim ve zorunlu alan hataları raporlanır", preview[2]);
r = await fn("kullanici-yonet", aal2, { islem: "ice_aktar", satirlar: rows, dosya_adi: "duman.csv" });
check(r.status === 200 && r.data.ozet.olusturulan === 1 && r.data.ozet.hatali === 2, "Hatalı satırlar aktarımı bozmaz; geçerli satır oluşturulur", r.data?.ozet);
const createdRow = r.data?.sonuclar?.[0];
check(!!createdRow?.gecici_parola, "Oluşturulan kullanıcı için geçici parola bir kez döner");
const newUserToken = await login(rows[0].eposta, createdRow.gecici_parola);
check(!!newUserToken, "İçe aktarılan kullanıcı geçici parolayla giriş yapar");
const audit = await fetch(`${API}/rest/v1/denetim_kayitlari?select=islem_turu,ayrintilar&islem_turu=eq.kullanici_ice_aktarildi&order=sira_no.desc&limit=1`, {
  headers: { apikey: KEY, Authorization: `Bearer ${aal2}` },
}).then((x) => x.json());
check(audit[0]?.ayrintilar?.dosya_adi === "duman.csv" && !JSON.stringify(audit[0]).includes(createdRow.gecici_parola), "İçe aktarma denetim kaydına yazılır (parola olmadan)", audit[0]);
r = await fn("kullanici-yonet", aal2, { islem: "olustur", kullanici: { eposta: `gvn${uniq}@demo-kampus.test`, ad: "Yeni", soyad: "Görevli", kullanici_turu: "guvenlik", sicil_no: `GVN-${uniq.slice(-4)}`, parola: "Gecici.Parola2026" } });
check(r.status === 200 && r.data.gecici_parola === null, "Yönetici tek güvenlik hesabı oluşturur (parolayı kendisi belirler)", r);

console.log("\n6) Cihaz geçidi (denetleyici)");
const controllers = await fetch(`${API}/rest/v1/donanim_denetleyicileri?select=denetleyici_id,kod`, { headers: { apikey: KEY, Authorization: `Bearer ${aal2}` } }).then((x) => x.json());
// Simülatör kuruluysa onun anahtarı kullanılır (anahtar döndürülmez, simülatör bozulmaz);
// değilse yönetici RPC'si ile yeni anahtar üretilir.
let controllerKey = "";
try {
  const simEnv = (await import("node:fs")).readFileSync(new URL("../../../simulator/.env", import.meta.url), "utf8");
  controllerKey = /^KUZEY_DENETLEYICI_ANAHTARI=(.+)$/m.exec(simEnv)?.[1]?.trim() ?? "";
} catch { /* simülatör kurulmamış */ }
r = await rpc("denetleyici_anahtari_olustur", guardFresh, { p_denetleyici_id: controllers.find((c) => c.kod === "KUZEY_DENETLEYICI")?.denetleyici_id ?? null });
check(r.status === 403, "Güvenlik görevlisi denetleyici anahtarı üretemez", r);
if (!controllerKey) {
  r = await rpc("denetleyici_anahtari_olustur", aal2, { p_denetleyici_id: controllers.find((c) => c.kod === "KUZEY_DENETLEYICI").denetleyici_id });
  controllerKey = r.data;
  check(typeof controllerKey === "string" && controllerKey.startsWith("uss_dk_"), "Yönetici denetleyici anahtarı üretir");
} else {
  check(controllerKey.startsWith("uss_dk_"), "Simülatörün denetleyici anahtarı kullanılıyor (döndürülmedi)");
}
const dev = (body, key = controllerKey) => fn("cihaz-gecidi", undefined, body, { "x-controller-code": "KUZEY_DENETLEYICI", "x-controller-key": key });
r = await dev({ islem: "sinyal" }, "uss_dk_yanlis");
check(r.status === 401, "Yanlış denetleyici anahtarı reddedilir", r);
r = await dev({ islem: "sinyal" });
check(r.status === 200 && r.data.kampus_girisi === "kuzey", "Denetleyici sinyal gönderir", r);
const eventId = randomUUID();
r = await dev({ islem: "kart", olay_kimligi: eventId, okuyucu_kodu: "K-T1-IC", kart_uid: "B0000004" });
check(r.status === 200 && r.data.sonuc === "izin", "Kart okutma sunucuda değerlendirilir (çıkış serbest)", r);
r = await dev({ islem: "kart", olay_kimligi: eventId, okuyucu_kodu: "K-T1-IC", kart_uid: "B0000004" });
check(r.data?.tekrar === true, "Aynı olay kimliği idempotenttir", r);
r = await dev({ islem: "kart", olay_kimligi: randomUUID(), okuyucu_kodu: "G-T1-DIS", kart_uid: "B0000004" });
check(r.status === 403, "Kuzey denetleyicisi Güney okuyucusu adına olay gönderemez", r);
r = await dev({ islem: "komutlar" });
// Simülatör çalışıyorsa komutu ondan önce almış olabilir: o durumda komut "iletildi/tamamlandi" olmalı.
const delivered = r.data?.komutlar?.some((k) => k.kapi_kodu === "K-T1") || (await fetch(`${API}/rest/v1/kapi_komutlari?select=durum,turnikeler(kod)&order=olusturma_zamani.desc&limit=5`, {
  headers: { apikey: KEY, Authorization: `Bearer ${aal2}` },
}).then((x) => x.json())).some((k) => k.turnikeler?.kod === "K-T1" && ["iletildi", "tamamlandi"].includes(k.durum));
check(r.status === 200 && delivered, "Terminalden gelen açma komutu denetleyiciye iletilir", r.data);

console.log(`\nSonuç: ${passed} geçti, ${failed} başarısız`);
process.exit(failed ? 1 : 0);
