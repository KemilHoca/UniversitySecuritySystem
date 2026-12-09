// panel-oturumu: Güvenlik veya yönetici web paneli oturumunu başlatır.
//  - Yönetici: Auth oturumu MFA ile aal2 olmalı (veritabanı da auth.sessions üzerinden doğrular).
//  - Güvenlik: Eşleştirilmiş terminal cihazının özel anahtarıyla imzalanmış
//    "<session_id>|<terminal_cihaz_id>|<zaman_damgasi_ms>" mesajı gerekir.
//    İmza, kayıtlı açık anahtarla (ECDSA P-256 / SHA-256) burada doğrulanır.
import { fromDbError, HttpError, readJson, serve } from "../_shared/http.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";

interface Body {
  terminal_cihaz_id?: string;
  zaman_damgasi?: number;
  imza?: string; // base64url, IEEE P1363 (r||s)
}

const MAX_SKEW_MS = 60_000;

function base64UrlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function verifyTerminalSignature(jwk: JsonWebKey, message: string, signature: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, ext: true },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      base64UrlToBytes(signature),
      new TextEncoder().encode(message),
    );
  } catch {
    return false;
  }
}

serve(async (req) => {
  const user = await requireUser(req);
  const body = await readJson<Body>(req);
  const admin = adminClient();

  if (!user.sessionId) throw new HttpError(401, "Oturum kimliği bulunamadı. Lütfen yeniden giriş yapın.");

  const { data: profile, error: profileError } = await admin
    .from("kullanicilar")
    .select("kullanici_turu, aktif")
    .eq("kullanici_id", user.userId)
    .maybeSingle();
  if (profileError) throw fromDbError(profileError);
  if (!profile?.aktif) throw new HttpError(403, "Hesabınız aktif değil.");

  let terminalDeviceId: string | null = null;

  if (profile.kullanici_turu === "guvenlik") {
    const { terminal_cihaz_id, zaman_damgasi, imza } = body;
    if (!terminal_cihaz_id || typeof zaman_damgasi !== "number" || !imza) {
      throw new HttpError(403, "Güvenlik paneli yalnızca eşleştirilmiş güvenlik terminalinden açılabilir.");
    }
    if (Math.abs(Date.now() - zaman_damgasi) > MAX_SKEW_MS) {
      throw new HttpError(403, "Terminal doğrulaması zaman aşımına uğradı. Bilgisayarın saatini kontrol edin ve tekrar deneyin.");
    }
    const { data: device, error: deviceError } = await admin
      .from("terminal_cihazlari")
      .select("terminal_cihaz_id, acik_anahtar_jwk, aktiflestirme_tarihi, iptal_tarihi")
      .eq("terminal_cihaz_id", terminal_cihaz_id)
      .maybeSingle();
    if (deviceError) throw fromDbError(deviceError);
    if (!device?.acik_anahtar_jwk || !device.aktiflestirme_tarihi || device.iptal_tarihi) {
      throw new HttpError(403, "Bu terminal cihazı eşleştirilmemiş veya iptal edilmiş.");
    }
    const message = `${user.sessionId}|${terminal_cihaz_id}|${zaman_damgasi}`;
    if (!(await verifyTerminalSignature(device.acik_anahtar_jwk as JsonWebKey, message, imza))) {
      throw new HttpError(403, "Terminal imzası doğrulanamadı.");
    }
    terminalDeviceId = terminal_cihaz_id;
  } else if (profile.kullanici_turu === "yonetici") {
    if (user.aal !== "aal2") throw new HttpError(403, "Yönetici paneli için MFA doğrulaması zorunludur.");
  } else {
    throw new HttpError(403, "Web paneli yalnızca güvenlik görevlileri ve yöneticiler içindir. Lütfen mobil uygulamayı kullanın.");
  }

  const { error } = await admin.rpc("panel_oturumu_baslat_sunucu", {
    p_kullanici_id: user.userId,
    p_auth_oturum_id: user.sessionId,
    p_terminal_cihaz_id: terminalDeviceId,
  });
  if (error) throw fromDbError(error);

  return { gecerli: true, kullanici_turu: profile.kullanici_turu };
});
