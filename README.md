# UniversitySecuritySystem — Üniversite Güvenlik ve Geçiş Kontrol Sistemi

> ⚠️ **Yalnızca demo/test.** Gerçek kişisel veri girilmez; gerçek güvenlik operasyonunda kullanılmaz.

Kampüsteki yaya turnikeleri (8 turnike / 16 okuyucu), araç bariyerleri (5), RFID/NFC kartlar, mobil QR geçişleri,
ziyaretçiler ve güvenlik görevlisi işlemlerini tek sistemde yöneten demo uygulama.

## Teknoloji yığını

| Katman | Teknoloji |
|---|---|
| Veritabanı | Supabase PostgreSQL 17 (tablo/sütun isimleri Türkçe) |
| Kimlik doğrulama | Supabase Auth (e-posta/parola, yönetici için TOTP MFA) |
| Sunucu mantığı | PostgreSQL fonksiyonları + Supabase Edge Functions (TypeScript/Deno) |
| Canlı bildirim | Supabase Realtime (Broadcast) |
| Web | Vite + React + TypeScript + Tailwind CSS |
| Mobil | React Native + Expo (SDK 58, Expo Router) + EAS Build |
| Donanım | TypeScript simülatörü, donanım ve plaka okuyucu adaptör arayüzleri |

## Klasör yapısı

Ayrı klasörler, ortak araç zinciri olmadan (monorepo aracı yok). Expo'nun bağımlılık çözümü workspace kurulumlarında sorun
çıkarabildiği için her uygulama kendi `package.json` dosyasına sahip olacak; ortak tek şey Supabase'in ürettiği tipler.

```
supabase/
  migrations/        SQL migration'ları (sıralı)
  tests/database/    pgTAP veritabanı testleri
  functions/         Edge Functions
  types/database.ts  Supabase'in ürettiği TypeScript tipleri
  seed.sql           Yerel demo verisi
apps/web/            Güvenlik ve yönetici web paneli
apps/mobile/         Öğrenci/personel mobil uygulaması (Expo)
simulator/           Turnike/bariyer simülatörü (yerel, 127.0.0.1:5180)
docs/                Türkçe teknik dokümantasyon
```

## Yerel geliştirme

Gereksinimler: Node.js 20+, Docker Desktop.

```powershell
npx supabase start          # yerel Supabase (ilk çalıştırmada imajlar iner)
npx supabase db reset       # migration'ları ve seed'i baştan uygular
npx supabase test db        # veritabanı testleri
npx supabase gen types typescript --local --schema public > supabase/types/database.ts
node supabase/tests/functions/duman-testi.mjs   # Edge Function duman testi
```

Web paneli (yerel):

```powershell
cd apps/web
npm install
# apps/web/.env.local: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_REF (bkz. apps/web/.env.example)
npm run dev
```

Mobil uygulama (yerel; ayrıntılar docs/yayinlama.md):

```powershell
cd apps/mobile
npm install
# apps/mobile/.env.local: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npx expo start
```

Donanım simülatörü (yerel):

```powershell
cd simulator
npm install
npm run kurulum:yerel
npm start
```

İlk kurulumda kulübe bilgisayarı için: yönetici panelinde *Terminaller* → *Eşleştirme kodu üret*, ardından kulübe bilgisayarında `/terminal-eslestir`.

## Bulut demo (canlı)

- Web paneli: **https://kampus-guvenlik-demo.vercel.app** (Vercel) (kurulum ve yayından önce yapılacaklar: [docs/yayinlama.md §2](docs/yayinlama.md)). Üretim derlemesini aynı güvenlik başlıklarıyla bulut projesine karşı yerelde denemek için: `npm --prefix apps/web run onizleme:bulut`.
- Simülatörü bulut projesine bağlamak: `npm --prefix simulator run kurulum:bulut -- --onay` → `npm --prefix simulator run start:bulut`.
- Bulut uçtan uca kontrolü (simülatör bulut modunda çalışırken): `node supabase/tests/functions/bulut-kontrolu.mjs`.

## Dokümantasyon

- [Mimari](docs/mimari.md)
- [Veritabanı](docs/veritabani.md) · [ER diyagramı](docs/er-diyagrami.mmd)
- [Güvenlik ve RLS](docs/guvenlik-ve-rls.md)
- [Erişim kuralları](docs/erisim-kurallari.md)
- [Donanım simülatörü](docs/donanim-simulatoru.md)
- [Test planı ve sonuçları](docs/test-plani.md)
- [Yayınlama, EAS Build](docs/yayinlama.md)
- [Demo hesapları](docs/demo-hesaplari.md)

## Gizli bilgiler

`.env` dosyaları commit edilmez (bkz. `.env.example`). `service_role`/secret anahtarı hiçbir istemciye konulmaz.
