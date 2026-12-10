# Yayınlama ve Kurulum

> Tüm yayınlar **yalnızca demo/test** içindir. Gerçek kişisel veri veya gerçek güvenlik operasyonu için kullanılmaz.

## 1. Supabase (demo backend)

| Öğe | Değer |
|---|---|
| Proje | `UniversitySecuritySystem` (`dvhvgyjzkykareoqdsnh`) |
| Bölge | `eu-west-1` (İrlanda). İlk tercih Frankfurt'tu; mevcut proje taşınmadı. |
| Şema | `supabase/migrations` → `npx supabase db push --remote` |
| Edge Functions | `npx supabase functions deploy --remote --use-api` |
| Demo verisi | İlk kurulumda bir kez: `update sistem_ayarlari set supabase_proje_ref = '<ref>'; select demo_verilerini_yukle(false);` |

Proje panelinde elle kontrol edilmesi gereken Auth ayarları (CLI ile değiştirilmedi; `config push` tüm Auth yapılandırmasını üzerine yazacağı için kullanılmadı):
- *Authentication → Sign In / Providers → Allow new users to sign up*: **kapalı** olmalı. 2026-12-10 kontrolünde (herkese açık `/auth/v1/settings` uç noktası) bulutta **açık** olduğu görüldü; canlı yayından önce kapatılmalıdır. Açık kalırsa web paketindeki yayınlanabilir anahtarla herkes Auth hesabı açabilir (bu hesaplar rol kaydı olmadığı için hiçbir veriye erişemez, ancak gereksiz hesap ve e-posta trafiği oluşur). Yönetici kullanıcı oluşturma bu ayardan etkilenmez.
- Parola: en az 10 karakter, küçük + büyük harf + rakam.
- MFA → TOTP: **açık** (yönetici için zorunlu).

Kontrol (gizli değer gerektirmez): `GET https://<ref>.supabase.co/auth/v1/settings` (başlık: `apikey: <yayınlanabilir anahtar>`) → `disable_signup: true` beklenir.

## 2. Web paneli (Vercel, `*.vercel.app`)

**Canlı adres:** https://kampus-guvenlik-demo.vercel.app (Vercel Hobby, GitHub `main` dalına her push otomatik yayınlanır; Root Directory `apps/web`).

Yapılandırma: [`apps/web/vercel.json`](../apps/web/vercel.json) — Vite derlemesi, tek sayfa uygulama yönlendirmesi ve güvenlik başlıkları:
`Content-Security-Policy` (betik yalnızca kendi alan adından; ağ bağlantısı yalnızca `*.supabase.co`; çerçeve içine alınamaz), `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (kamera/mikrofon/konum kapalı), HSTS, `X-Robots-Tag: noindex`.
Aynı başlıklar `vite preview` ile yerelde de uygulanır (tek kaynak `vercel.json`).

**Plan:** Vercel *Hobby* planı ücretsizdir ancak yalnızca **kişisel, ticari olmayan** kullanım içindir. Proje ticari bir iş (ör. kuruma satış/teklif) kapsamındaysa ücretli plan gerekir; bu karar proje sahibine aittir. Güncel koşullar vercel.com/legal'da kontrol edilmelidir.

### 2.1 Yayından ÖNCE (sıra önemli)
1. Supabase'de açık kaydı kapatın (bkz. §1).
2. Vercel'de projeyi oluşturun (aşağıda).
3. **Adresi kimseyle paylaşmadan önce** canlı sitede `yonetici@demo-kampus.test` ile giriş yapın → TOTP'yi kendi telefonunuza kaydedin → *Parolamı Değiştir* ile yönetici parolasını yalnızca sizin bildiğiniz bir parolayla değiştirin. (Demo parolası herkese açık dokümanda yazdığı için bu adım atlanırsa adresi bilen biri önce davranıp kendi doğrulayıcısını kaydedebilir. Demo sıfırlama yönetici parolasına ve MFA kaydına dokunmaz.)
4. Yönetici panelinde *Terminaller → Eşleştirme kodu üret* → kulübe bilgisayarında `/terminal-eslestir`.

### 2.2 Vercel'de oluşturma (önerilen: GitHub bağlantısı)
1. vercel.com → *Add New → Project* → GitHub deposunu içe aktarın.
2. **Root Directory:** `apps/web` (Framework: Vite — `vercel.json`'dan okunur).
3. *Environment Variables* (gizli olmayan değerler; Production ve Preview):
   | Değişken | Değer |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://dvhvgyjzkykareoqdsnh.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → *Project Settings → API Keys* → **Publishable** anahtar (`sb_publishable_…`). **Secret/service_role anahtarı asla girilmez.** |
   | `VITE_SUPABASE_PROJECT_REF` | `dvhvgyjzkykareoqdsnh` |
4. *Deploy*. Sonraki her `git push` otomatik yeniden yayınlar.

Alternatif (CLI): `npx vercel login` → `npx vercel --cwd apps/web` (ilk seferde aynı ortam değişkenleri sorulur/eklenir) → `npx vercel --cwd apps/web --prod`.

Uygulama yalnızca e-posta+parola girişi kullandığı için Supabase'de ek yönlendirme adresi (Redirect URL) gerekmez.

### 2.3 Yayından önce yerel prova
`apps/web/.env.bulut.local` (gitignore'da; bulut adresi ve yayınlanabilir anahtar) ile üretim derlemesini aynı güvenlik başlıklarıyla bulut projesine karşı çalıştırır:

```powershell
npm --prefix apps/web run onizleme:bulut
```
→ http://localhost:4173

### 2.4 Bulut simülatörü
```powershell
npm --prefix simulator run kurulum:bulut -- --onay
```
```powershell
npm --prefix simulator run start:bulut
```
Kurulum betiği bağlı projede denetleyici anahtarlarını yeniler (eskiler geçersiz olur) ve `simulator/.env.bulut` dosyasına yazar; anahtar ekrana basılmaz, service_role anahtarı kullanılmaz (Supabase CLI girişi gerekir). Simülatör yalnızca `127.0.0.1:5181` adresinde çalışır, ayrı bir çevrimdışı kuyruk (`.veri-bulut`) kullanır.

## 3. Mobil uygulama (Expo / EAS Build)

Uygulama: [`apps/mobile`](../apps/mobile) — Expo SDK 58, Expo Router. Paket kimliği: `com.demo.kampusgecis` (Android ve iOS).

### 3.1 Ortam değişkenleri
| Değişken | Açıklama |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase proje adresi |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yayınlanabilir (publishable) anahtar — gizli değildir |

`EXPO_PUBLIC_` ile başlayan değerler uygulama paketine gömülür; bu nedenle **gizli anahtar asla bu öneklerle tanımlanmaz**. Yerelde `apps/mobile/.env.local`, EAS derlemelerinde EAS ortam değişkenleri kullanılır:

```powershell
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --environment preview --visibility plaintext
```
```powershell
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <publishable-anahtar> --environment preview --visibility plaintext
```
(Aynısı `production` ortamı için de yapılır.)

### 3.2 En hızlı deneme: Expo Go (derleme gerektirmez)
Kullanılan tüm yerel modüller (kamera, güvenli depolama, SVG) Expo Go içinde bulunur.
1. Telefona Expo Go'yu kurun (SDK 58 ile uyumlu sürüm).
2. `apps/mobile/.env.local` içinde Supabase adresi telefonun erişebileceği bir adres olmalıdır: bulut projesi veya bilgisayarın **yerel ağ IP'si** (`127.0.0.1` telefondan erişilemez).
3. `cd apps/mobile` → `npx expo start` → QR'yi Expo Go ile okutun.

### 3.3 EAS Build profilleri (`apps/mobile/eas.json`)
| Profil | Amaç | Çıktı |
|---|---|---|
| `development` | Geliştirme istemcisi | Dahili dağıtım |
| `preview` | Test/kurulum | **Android: APK** (doğrudan kurulabilir) · iOS: dahili dağıtım (kayıtlı cihazlar) |
| `preview-ios-simulator` | iOS Simülatör derlemesi | Yalnızca macOS Simülatörde çalışır; Apple hesabı gerektirmez |
| `production` | Mağaza derlemesi | Android AAB, iOS IPA |

Derleme komutları (Expo hesabıyla giriş gerekir — kullanıcı tarafından yapılır):
```powershell
cd apps/mobile
```
```powershell
npx eas-cli@latest login
```
```powershell
npx eas-cli@latest build --platform android --profile preview
```
```powershell
npx eas-cli@latest build --platform ios --profile preview
```

### 3.4 Mevcut EAS kurulumu (2026-12-10)
- Expo projesi: `@kemilhoca/kampus-gecis-demo` (`eas init`; proje kimliği `app.json` → `extra.eas.projectId`).
- EAS ortam değişkenleri (`preview` ve `production`, düz metin — gizli değildir): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (bulut projesi). `.env.local` derlemeye yüklenmez (gitignore).
- Android imzalama anahtarı EAS sunucusunda üretildi ve orada saklanır (yerelde anahtar dosyası yok).
- İlk Android `preview` APK derlemesi başlatıldı (bkz. expo.dev → projeler → kampus-gecis-demo → Builds).

### 3.5 Platform gereksinimleri ve sınırlar (dürüst özet)
- **Expo hesabı** ücretsizdir; ücretsiz planda derleme sayısı ve kuyruk bekleme süresi sınırlıdır. Güncel koşullar expo.dev'de kontrol edilmelidir.
- **Android:** `preview` profili imzalı bir **APK** üretir; EAS imzalama anahtarını kendisi oluşturabilir. APK, telefonda "bilinmeyen kaynaklardan yükleme" izni verilerek kurulur. Google Play'e yüklemek (AAB) ayrıca bir Google Play geliştirici hesabı (tek seferlik ücretli) gerektirir.
- **iOS:** Gerçek iPhone'a kurmak (dahili dağıtım / ad hoc) veya **TestFlight** için **Apple Developer Program üyeliği (yıllık ücretli)** zorunludur; cihazlar dahili dağıtım için kaydedilmelidir. Üyelik olmadan yalnızca macOS'ta iOS Simülatör derlemesi (`preview-ios-simulator`) veya Expo Go ile deneme yapılabilir. "Her iPhone'a doğrudan kurulur" gibi bir durum **yoktur**.
- Ücret doğuracak hiçbir adım (Apple / Google hesapları) proje sahibinin onayı olmadan atılmaz.
