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

Proje panelinde elle kontrol edilmesi gereken Auth ayarları (CLI ile değiştirilmedi):
- *Allow new users to sign up*: **kapalı** (açık kayıt yok).
- Parola: en az 10 karakter, küçük + büyük harf + rakam.
- MFA → TOTP: **açık** (yönetici için zorunlu).

## 2. Web paneli

*(Aşama 5'te yayınlanacak — Vercel `*.vercel.app` ücretsiz alt alan adı; koşullar yayın anında kontrol edilecek.)*

Ortam değişkenleri (yalnızca gizli olmayan değerler): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_REF`.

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

### 3.4 Platform gereksinimleri ve sınırlar (dürüst özet)
- **Expo hesabı** ücretsizdir; ücretsiz planda derleme sayısı ve kuyruk bekleme süresi sınırlıdır. Güncel koşullar expo.dev'de kontrol edilmelidir.
- **Android:** `preview` profili imzalı bir **APK** üretir; EAS imzalama anahtarını kendisi oluşturabilir. APK, telefonda "bilinmeyen kaynaklardan yükleme" izni verilerek kurulur. Google Play'e yüklemek (AAB) ayrıca bir Google Play geliştirici hesabı (tek seferlik ücretli) gerektirir.
- **iOS:** Gerçek iPhone'a kurmak (dahili dağıtım / ad hoc) veya **TestFlight** için **Apple Developer Program üyeliği (yıllık ücretli)** zorunludur; cihazlar dahili dağıtım için kaydedilmelidir. Üyelik olmadan yalnızca macOS'ta iOS Simülatör derlemesi (`preview-ios-simulator`) veya Expo Go ile deneme yapılabilir. "Her iPhone'a doğrudan kurulur" gibi bir durum **yoktur**.
- Ücret doğuracak hiçbir adım (Apple / Google hesapları) proje sahibinin onayı olmadan atılmaz.
