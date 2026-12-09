// parola-degistir: "Parolamı Değiştir". Mevcut parola sunucuda (veritabanında bcrypt
// karşılaştırmasıyla) doğrulanır; 15 dk içinde 5 hatalı denemeden sonra kilitlenir.
// Parolalar loglanmaz ve hiçbir tabloya yazılmaz.
import { fromDbError, HttpError, readJson, serve } from "../_shared/http.ts";
import { passwordPolicyError } from "../_shared/password.ts";
import { adminClient, requireUser } from "../_shared/supabase.ts";

interface Body {
  mevcut_parola?: string;
  yeni_parola?: string;
}

serve(async (req) => {
  const user = await requireUser(req);
  const { mevcut_parola = "", yeni_parola = "" } = await readJson<Body>(req);
  const admin = adminClient();

  const policyError = passwordPolicyError(yeni_parola);
  if (policyError) throw new HttpError(400, policyError);
  if (mevcut_parola === yeni_parola) throw new HttpError(400, "Yeni parola mevcut paroladan farklı olmalıdır.");

  const { data: profile, error: profileError } = await admin
    .from("kullanicilar").select("aktif").eq("kullanici_id", user.userId).maybeSingle();
  if (profileError) throw fromDbError(profileError);
  if (!profile?.aktif) throw new HttpError(403, "Hesabınız aktif değil.");

  const { data: valid, error: verifyError } = await admin.rpc("mevcut_parolayi_dogrula_sunucu", {
    p_kullanici_id: user.userId,
    p_parola: mevcut_parola,
  });
  if (verifyError) throw fromDbError(verifyError);
  if (valid !== true) throw new HttpError(400, "Mevcut parola hatalı.");

  const { error: updateError } = await admin.auth.admin.updateUserById(user.userId, { password: yeni_parola });
  if (updateError) throw new HttpError(400, "Parola güncellenemedi. Parola politikasını kontrol edin.");

  const { error: auditError } = await admin.rpc("parola_degisimi_denetle", { p_kullanici_id: user.userId });
  if (auditError) throw fromDbError(auditError);

  return { basarili: true };
});
