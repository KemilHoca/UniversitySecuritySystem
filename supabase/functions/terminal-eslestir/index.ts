// terminal-eslestir: Kulübe bilgisayarını bir güvenlik terminaline eşleştirir.
// Kimlik kanıtı: yöneticinin ürettiği tek kullanımlık, 10 dk geçerli eşleştirme kodu.
// Tarayıcı yalnızca açık anahtarını gönderir; özel anahtar cihazdan çıkmaz.
import { fromDbError, HttpError, readJson, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

interface Body {
  eslestirme_kodu?: string;
  acik_anahtar_jwk?: JsonWebKey;
}

const B64URL = /^[A-Za-z0-9_-]{43}$/; // P-256 koordinatı: 32 bayt

serve(async (req) => {
  const { eslestirme_kodu, acik_anahtar_jwk: jwk } = await readJson<Body>(req);
  const code = (eslestirme_kodu ?? "").trim().toUpperCase();
  if (!/^[0-9A-F]{10}$/.test(code)) throw new HttpError(400, "Eşleştirme kodu 10 karakter olmalıdır.");
  if (!jwk || jwk.kty !== "EC" || jwk.crv !== "P-256" || !B64URL.test(jwk.x ?? "") || !B64URL.test(jwk.y ?? "") || "d" in jwk) {
    throw new HttpError(400, "Geçersiz açık anahtar.");
  }

  // Anahtarın gerçekten geçerli bir P-256 noktası olduğunu doğrula.
  try {
    await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  } catch {
    throw new HttpError(400, "Geçersiz açık anahtar.");
  }

  const { data, error } = await adminClient().rpc("terminal_cihazi_eslestir_sunucu", {
    p_eslestirme_kodu: code,
    p_acik_anahtar_jwk: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y },
  });
  if (error) throw fromDbError(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new HttpError(403, "Eşleştirme kodu geçersiz veya süresi dolmuş.");
  return { terminal_cihaz_id: row.terminal_cihaz_id, terminal_kodu: row.terminal_kodu };
});
