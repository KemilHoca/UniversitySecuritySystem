// kullanici-yonet: Yönetici kullanıcı oluşturma ve toplu içe aktarma.
// İşlemler:
//   onizle    — satırları sunucuda doğrular (zorunlu alan, biçim, dosya içi ve
//               veritabanındaki yinelenen kayıtlar); hiçbir şey oluşturmaz.
//   olustur   — tek kullanıcı oluşturur.
//   ice_aktar — geçerli satırları oluşturur; hatalı satırlar raporlanır, aktarımı bozmaz.
// Auth hesabı Admin API ile açılır, profil kullanici_olustur_sunucu() ile yazılır;
// profil yazılamazsa açılan Auth hesabı geri silinir.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { fromDbError, HttpError, readJson, serve } from "../_shared/http.ts";
import { generatePassword, passwordPolicyError } from "../_shared/password.ts";
import { adminClient, requireAdmin } from "../_shared/supabase.ts";

type UserType = "ogrenci" | "personel" | "guvenlik" | "yonetici";

export interface UserRow {
  eposta?: string;
  ad?: string;
  soyad?: string;
  kullanici_turu?: string;
  ogrenci_no?: string;
  fakulte?: string;
  bolum?: string;
  sinif?: string | number;
  personel_no?: string;
  personel_turu?: string;
  birim_adi?: string;
  unvan?: string;
  sicil_no?: string;
  parola?: string;
}

interface RowResult {
  satir_no: number;
  eposta: string;
  durum: "gecerli" | "hata" | "olusturuldu";
  hatalar: string[];
  gecici_parola?: string;
}

const MAX_ROWS = 500;
const USER_TYPES: UserType[] = ["ogrenci", "personel", "guvenlik", "yonetici"];
const STAFF_TYPES = ["akademik", "idari", "hizmet"];
const TYPE_ALIASES: Record<string, UserType> = {
  ogrenci: "ogrenci", "öğrenci": "ogrenci",
  personel: "personel",
  guvenlik: "guvenlik", "güvenlik": "guvenlik",
  yonetici: "yonetici", "yönetici": "yonetici",
};

const s = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());

function normalize(row: UserRow): UserRow {
  const out: UserRow = {};
  for (const [k, v] of Object.entries(row)) (out as Record<string, string>)[k] = s(v);
  out.eposta = s(row.eposta).toLowerCase();
  out.kullanici_turu = TYPE_ALIASES[s(row.kullanici_turu).toLocaleLowerCase("tr-TR")] ?? s(row.kullanici_turu);
  out.personel_turu = s(row.personel_turu).toLocaleLowerCase("tr-TR").replace("ı", "i");
  out.personel_no = s(row.personel_no).toUpperCase();
  out.sicil_no = s(row.sicil_no).toUpperCase();
  return out;
}

/** Biçim ve zorunlu alan kontrolleri (veritabanı kısıtlarıyla aynı kurallar). */
function validateShape(row: UserRow): string[] {
  const errors: string[] = [];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.eposta ?? "")) errors.push("E-posta geçersiz.");
  if (!row.ad || row.ad.length > 100) errors.push("Ad zorunludur (en fazla 100 karakter).");
  if (!row.soyad || row.soyad.length > 100) errors.push("Soyad zorunludur (en fazla 100 karakter).");
  const type = row.kullanici_turu as UserType;
  if (!USER_TYPES.includes(type)) {
    errors.push("Kullanıcı türü ogrenci, personel, guvenlik veya yonetici olmalıdır.");
    return errors;
  }
  if (type === "ogrenci") {
    if (!/^[0-9]{6,12}$/.test(row.ogrenci_no ?? "")) errors.push("Öğrenci no 6–12 rakam olmalıdır.");
    if (!row.fakulte) errors.push("Fakülte zorunludur.");
    if (!row.bolum) errors.push("Bölüm zorunludur.");
    if (row.sinif && !/^[1-7]$/.test(String(row.sinif))) errors.push("Sınıf 1–7 arasında olmalıdır.");
  } else if (type === "personel") {
    if (!/^[A-Z0-9-]{3,20}$/.test(row.personel_no ?? "")) errors.push("Personel no 3–20 karakter (harf, rakam, tire) olmalıdır.");
    if (!STAFF_TYPES.includes(row.personel_turu ?? "")) errors.push("Personel türü akademik, idari veya hizmet olmalıdır.");
    if (!row.birim_adi) errors.push("Birim adı zorunludur.");
  } else {
    if (!/^[A-Z0-9-]{3,20}$/.test(row.sicil_no ?? "")) errors.push("Sicil no 3–20 karakter (harf, rakam, tire) olmalıdır.");
  }
  if (row.parola) {
    const pe = passwordPolicyError(row.parola);
    if (pe) errors.push(pe);
  }
  return errors;
}

function numberKey(row: UserRow): string | null {
  if (row.kullanici_turu === "ogrenci") return row.ogrenci_no ? `ogrenci_no:${row.ogrenci_no}` : null;
  if (row.kullanici_turu === "personel") return row.personel_no ? `personel_no:${row.personel_no}` : null;
  if (row.kullanici_turu === "guvenlik") return row.sicil_no ? `guvenlik_sicil:${row.sicil_no}` : null;
  if (row.kullanici_turu === "yonetici") return row.sicil_no ? `yonetici_sicil:${row.sicil_no}` : null;
  return null;
}

/** Veritabanında zaten bulunan e-posta ve numaraları toplar. */
async function existingKeys(admin: SupabaseClient, rows: UserRow[]): Promise<Set<string>> {
  const keys = new Set<string>();
  const emails = [...new Set(rows.map((r) => r.eposta).filter(Boolean))] as string[];
  const chunk = <T>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

  for (const part of chunk(emails, 100)) {
    const { data, error } = await admin.from("kullanicilar").select("eposta").in("eposta", part);
    if (error) throw fromDbError(error);
    data?.forEach((d) => keys.add(`eposta:${d.eposta}`));
  }
  const lookups: [string, string, string, UserType][] = [
    ["ogrenciler", "ogrenci_no", "ogrenci_no", "ogrenci"],
    ["personeller", "personel_no", "personel_no", "personel"],
    ["guvenlikler", "sicil_no", "guvenlik_sicil", "guvenlik"],
    ["yoneticiler", "sicil_no", "yonetici_sicil", "yonetici"],
  ];
  for (const [table, column, prefix, type] of lookups) {
    const field = column === "sicil_no" ? "sicil_no" : column;
    const values = [...new Set(rows.filter((r) => r.kullanici_turu === type).map((r) => (r as Record<string, string>)[field]).filter(Boolean))];
    for (const part of chunk(values, 100)) {
      const { data, error } = await admin.from(table).select(column).in(column, part);
      if (error) throw fromDbError(error);
      (data as Record<string, string>[] | null)?.forEach((d) => keys.add(`${prefix}:${d[column]}`));
    }
  }
  return keys;
}

async function validateRows(admin: SupabaseClient, rawRows: UserRow[]): Promise<{ rows: UserRow[]; results: RowResult[] }> {
  if (!Array.isArray(rawRows) || rawRows.length === 0) throw new HttpError(400, "Aktarılacak satır yok.");
  if (rawRows.length > MAX_ROWS) throw new HttpError(400, `Tek seferde en fazla ${MAX_ROWS} satır aktarılabilir.`);
  const rows = rawRows.map(normalize);
  const existing = await existingKeys(admin, rows);
  const seen = new Map<string, number>();

  const results = rows.map((row, i): RowResult => {
    const errors = validateShape(row);
    const keys = [`eposta:${row.eposta}`, numberKey(row)].filter(Boolean) as string[];
    for (const key of keys) {
      const label = key.startsWith("eposta") ? "E-posta" : "Numara/sicil";
      if (existing.has(key)) errors.push(`${label} sistemde zaten kayıtlı.`);
      if (seen.has(key)) errors.push(`${label} dosyada ${seen.get(key)}. satırda da var.`);
      else seen.set(key, i + 1);
    }
    return { satir_no: i + 1, eposta: row.eposta ?? "", durum: errors.length ? "hata" : "gecerli", hatalar: errors };
  });
  return { rows, results };
}

function extraFields(row: UserRow): Record<string, unknown> {
  switch (row.kullanici_turu) {
    case "ogrenci":
      return { ogrenci_no: row.ogrenci_no, fakulte: row.fakulte, bolum: row.bolum, sinif: row.sinif || null };
    case "personel":
      return { personel_no: row.personel_no, personel_turu: row.personel_turu, birim_adi: row.birim_adi, unvan: row.unvan || null };
    default:
      return { sicil_no: row.sicil_no, unvan: row.unvan || null };
  }
}

async function createOne(admin: SupabaseClient, row: UserRow, actorId: string, source: string): Promise<{ id: string; password?: string }> {
  const password = row.parola || generatePassword();
  const { data, error } = await admin.auth.admin.createUser({
    email: row.eposta,
    password,
    email_confirm: true,
    app_metadata: { olusturan: "yonetici" },
  });
  if (error || !data.user) {
    const msg = /already|registered|exists/i.test(error?.message ?? "") ? "E-posta Auth sisteminde zaten kayıtlı." : "Auth hesabı oluşturulamadı.";
    throw new HttpError(400, msg);
  }
  const { error: profileError } = await admin.rpc("kullanici_olustur_sunucu", {
    p_kullanici_id: data.user.id,
    p_eposta: row.eposta,
    p_ad: row.ad,
    p_soyad: row.soyad,
    p_tur: row.kullanici_turu,
    p_ek: extraFields(row),
    p_islem_yapan: actorId,
    p_kaynak: source,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw fromDbError(profileError);
  }
  return { id: data.user.id, password: row.parola ? undefined : password };
}

interface Body {
  islem?: "onizle" | "olustur" | "ice_aktar";
  kullanici?: UserRow;
  satirlar?: UserRow[];
  dosya_adi?: string;
}

serve(async (req) => {
  const actor = await requireAdmin(req);
  const body = await readJson<Body>(req);
  const admin = adminClient();

  if (body.islem === "onizle") {
    const { results } = await validateRows(admin, body.satirlar ?? []);
    return { sonuclar: results };
  }

  if (body.islem === "olustur") {
    const { rows, results } = await validateRows(admin, [body.kullanici ?? {}]);
    if (results[0].durum === "hata") throw new HttpError(400, results[0].hatalar.join(" "));
    const created = await createOne(admin, rows[0], actor.userId, "tekil");
    return { kullanici_id: created.id, gecici_parola: created.password ?? null };
  }

  if (body.islem === "ice_aktar") {
    const { rows, results } = await validateRows(admin, body.satirlar ?? []);
    for (let i = 0; i < rows.length; i++) {
      if (results[i].durum === "hata") continue;
      try {
        const created = await createOne(admin, rows[i], actor.userId, "ice_aktarma");
        results[i].durum = "olusturuldu";
        results[i].gecici_parola = created.password;
      } catch (e) {
        results[i].durum = "hata";
        results[i].hatalar.push(e instanceof HttpError ? e.message : "Beklenmeyen hata.");
      }
    }
    const summary = {
      dosya_adi: (body.dosya_adi ?? "").slice(0, 200),
      toplam_satir: rows.length,
      olusturulan: results.filter((r) => r.durum === "olusturuldu").length,
      hatali: results.filter((r) => r.durum === "hata").length,
      hatali_satirlar: results.filter((r) => r.durum === "hata").map((r) => ({ satir_no: r.satir_no, hatalar: r.hatalar })),
    };
    const { error } = await admin.rpc("kullanici_ice_aktarma_denetle", { p_islem_yapan: actor.userId, p_ayrintilar: summary });
    if (error) throw fromDbError(error);
    return { ozet: summary, sonuclar: results };
  }

  throw new HttpError(400, "Geçersiz işlem.");
});
