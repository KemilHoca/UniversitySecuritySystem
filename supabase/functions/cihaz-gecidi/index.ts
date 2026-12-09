// cihaz-gecidi: Kapı denetleyicilerinin (simülatör; ileride ESP32 / Raspberry Pi)
// sunucuyla tek iletişim noktası. Denetleyici, yönetici panelinde üretilen
// anahtarıyla kimlik doğrular (veritabanında yalnızca sha256 özeti vardır) ve
// yalnızca kendi kampüs girişindeki kapılar adına olay gönderebilir.
// Denetleyici karar VERMEZ; kararı veritabanındaki erişim motoru verir.
import { fromDbError, HttpError, readJson, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

type Action = "sinyal" | "kart" | "qr" | "challenge" | "plaka" | "komutlar" | "komut_tamam" | "cevrimdisi_aktar";

interface Body {
  islem?: Action;
  olay_kimligi?: string;
  olay_zamani?: string;
  okuyucu_kodu?: string;
  bariyer_kodu?: string;
  kart_uid?: string;
  qr_icerigi?: string;
  plaka?: string;
  yon?: "giris" | "cikis";
  guven_skoru?: number;
  kaynak_cihaz?: string;
  komut_id?: string;
  durum?: "cevrimici" | "cevrimdisi";
  olaylar?: unknown[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(value: string | undefined, name: string): string {
  if (!value || !UUID.test(value)) throw new HttpError(400, `${name} geçerli bir UUID olmalıdır.`);
  return value;
}

function eventTime(value: string | undefined): string {
  if (!value) return new Date().toISOString();
  const t = Date.parse(value);
  if (Number.isNaN(t)) throw new HttpError(400, "olay_zamani geçersiz.");
  return new Date(t).toISOString();
}

serve(async (req) => {
  const code = req.headers.get("x-controller-code") ?? "";
  const key = req.headers.get("x-controller-key") ?? "";
  if (!code || !key) throw new HttpError(401, "Denetleyici kimlik bilgisi eksik.");

  const admin = adminClient();
  const { data: campus, error: authError } = await admin.rpc("denetleyici_dogrula", { p_kod: code, p_anahtar: key });
  if (authError || !campus) throw new HttpError(401, "Denetleyici kimliği doğrulanamadı.");

  const body = await readJson<Body>(req);
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw fromDbError(error);
    return data;
  };

  switch (body.islem) {
    case "sinyal":
      await rpc("denetleyici_sinyali", { p_kampus_girisi: campus, p_durum: body.durum === "cevrimdisi" ? "cevrimdisi" : "cevrimici" });
      return { kampus_girisi: campus, sunucu_zamani: new Date().toISOString() };

    case "kart":
      return await rpc("kart_okutma_degerlendir", {
        p_olay_kimligi: requireUuid(body.olay_kimligi, "olay_kimligi"),
        p_kampus_girisi: campus,
        p_okuyucu_kodu: body.okuyucu_kodu,
        p_kart_uid: body.kart_uid,
        p_olay_zamani: eventTime(body.olay_zamani),
      });

    case "qr":
      return await rpc("qr_okutma_degerlendir", {
        p_olay_kimligi: requireUuid(body.olay_kimligi, "olay_kimligi"),
        p_kampus_girisi: campus,
        p_okuyucu_kodu: body.okuyucu_kodu,
        p_qr_icerigi: body.qr_icerigi ?? "",
        p_olay_zamani: eventTime(body.olay_zamani),
      });

    case "challenge": {
      const data = await rpc("qr_challenge_olustur", { p_kampus_girisi: campus, p_okuyucu_kodu: body.okuyucu_kodu });
      return Array.isArray(data) ? data[0] : data;
    }

    case "plaka":
      return await rpc("plaka_okuma_degerlendir", {
        p_olay_kimligi: requireUuid(body.olay_kimligi, "olay_kimligi"),
        p_kampus_girisi: campus,
        p_bariyer_kodu: body.bariyer_kodu,
        p_plaka: body.plaka ?? "",
        p_yon: body.yon,
        p_guven_skoru: body.guven_skoru ?? null,
        p_kaynak_cihaz: body.kaynak_cihaz ?? null,
        p_olay_zamani: eventTime(body.olay_zamani),
      });

    case "komutlar":
      return { komutlar: await rpc("kapi_komutlarini_al", { p_kampus_girisi: campus }) };

    case "komut_tamam":
      await rpc("kapi_komutu_tamamlandi", { p_kampus_girisi: campus, p_komut_id: requireUuid(body.komut_id, "komut_id") });
      return { tamam: true };

    case "cevrimdisi_aktar":
      if (!Array.isArray(body.olaylar)) throw new HttpError(400, "olaylar bir dizi olmalıdır.");
      return { sonuclar: await rpc("cevrimdisi_olaylari_aktar", { p_kampus_girisi: campus, p_olaylar: body.olaylar }) };

    default:
      throw new HttpError(400, "Geçersiz işlem.");
  }
});
