# Sistem Mimarisi

> Yalnızca demo/test. Gerçek donanım bağlı değildir; kapılar simülatörle temsil edilir.

## 1. Bileşenler

```mermaid
flowchart LR
  subgraph Istemciler["İstemciler (güvenilmez)"]
    W["Web paneli<br/>Vite + React<br/>güvenlik + yönetici"]
    M["Mobil uygulama<br/>Expo / React Native<br/>öğrenci + personel"]
    S["Kapı denetleyicisi<br/>(simülatör; ileride ESP32 / RPi)"]
  end
  subgraph Supabase["Supabase demo projesi (eu-west-1)"]
    A["Auth<br/>e-posta/parola, TOTP MFA"]
    EF["Edge Functions<br/>panel-oturumu · terminal-eslestir<br/>parola-degistir · kullanici-yonet · cihaz-gecidi"]
    DB[("PostgreSQL<br/>RLS · kısıtlar · erişim motoru<br/>append-only kayıtlar")]
    RT["Realtime<br/>Broadcast + Postgres Changes"]
  end
  W -- "publishable anahtar + JWT<br/>RLS'li okuma, RPC" --> DB
  W -- JWT --> EF
  M -- JWT --> DB
  S -- "denetleyici anahtarı" --> EF
  EF -- "service_role (yalnız sunucuda)" --> DB
  EF --> A
  DB -- "şüpheli geçiş yayını" --> RT
  RT -- "özel kanal: guvenlik:uyarilar" --> W
```

| Bileşen | Klasör | Sorumluluk |
|---|---|---|
| Veritabanı | `supabase/migrations` | Veri modeli, bütünlük kısıtları, RLS, erişim karar motoru, değiştirilemez kayıtlar, şüpheli geçiş tespiti |
| Edge Functions | `supabase/functions` | `service_role` gerektiren işler: panel oturumu açılışı (terminal imzası / MFA kontrolü), terminal eşleştirme, parola değişimi, Auth hesabı oluşturma ve içe aktarma, donanım denetleyicisi geçidi |
| Web | `apps/web` | Güvenlik paneli (kulübe bilgisayarı) ve yönetici paneli |
| Mobil | `apps/mobile` *(Aşama 4)* | Öğrenci/personel: profil, geçiş geçmişi, parola, kayıp kart, iki yönlü QR |
| Simülatör | `simulator` | 8 turnike / 16 okuyucu / 5 bariyer, bağlantı kesintisi ve fiziksel manuel kontrol senaryoları |

### Klasör yapısı kararı
Tek depo, ayrı klasörler; monorepo aracı (workspaces/turborepo) **kullanılmadı**. Gerekçe: Expo/Metro'nun workspace bağımlılık çözümü ek yapılandırma ister ve bu projede uygulamalar arasında paylaşılan kod yok denecek kadar az. Ortak tek parça, Supabase CLI'ın ürettiği `supabase/types/database.ts` tip dosyasıdır; web onu yalnızca **tip** olarak içe aktarır (paketlenmez).

## 2. Güven sınırları

1. **Tarayıcı ve mobil güvenilmez.** Yalnızca `publishable` anahtarı taşır. Yetki kontrolleri arayüzde yalnızca kullanıcı deneyimi içindir.
2. **Veritabanı son karar verendir.** İstemci rollerinin tablolara yazma yetkisi yoktur; her yazma, rolü/oturumu/terminali doğrulayan bir `security definer` fonksiyondan geçer. Okuma RLS ile sınırlıdır.
3. **Edge Functions** `service_role`'ü yalnızca sunucu ortamında kullanır; kullanıcı yetkisini ya JWT'yi Auth ile doğrulayarak ya da kullanıcının kendi JWT'siyle `yonetici_mi()` gibi veritabanı kontrollerini çağırarak belirler.
4. **Denetleyici (donanım/simülatör)** karar vermez; olay bildirir. Kararı veritabanı verir ve kaydeder.

Ayrıntılar: [guvenlik-ve-rls.md](guvenlik-ve-rls.md).

## 3. Temel veri akışları

### 3.1 Güvenlik görevlisi girişi
1. Görevli kulübe bilgisayarında e-posta/parola ile giriş yapar (Supabase Auth).
2. Web, IndexedDB'deki **dışa aktarılamaz** cihaz anahtarıyla `session_id | terminal_cihaz_id | zaman` mesajını imzalar.
3. `panel-oturumu` fonksiyonu imzayı kayıtlı açık anahtarla doğrular ve `panel_oturumu_baslat_sunucu()` ile terminale bağlı panel oturumunu açar.
4. Sonraki her işlemde terminal kapsamı `aktif_terminal_id()` ile **sunucuda** belirlenir.
5. İstemci etkinlik oldukça `panel_etkinligi_bildir()` çağırır; 5 dk hareketsizlikte sunucu oturumu kapatır ve Auth oturumunu siler.

### 3.2 Yönetici girişi
E-posta/parola → TOTP doğrulaması (Auth oturumu `aal2`) → `panel-oturumu` → panel oturumu. MFA'sız JWT ile hiçbir yönetici verisine erişilemez.

### 3.3 Kart okutma (simülatör → sunucu)
Denetleyici `cihaz-gecidi`'ne anahtarıyla bağlanır → `kart_okutma_degerlendir()` → karar + `erisim_kayitlari` satırı (hash zinciri) → ret ise şüpheli geçiş tetikleyicisi → gerekirse iki terminale Broadcast.

### 3.4 Manuel açma
Güvenlik paneli → `kapi_manuel_ac()` (terminal kapsamı kontrolü) → erişim kaydı + `kapi_komutlari` satırı → denetleyici komutu çeker (`cihaz-gecidi` / `komutlar`) ve kapıyı açar.

### 3.5 Kullanıcı oluşturma / içe aktarma
Yönetici paneli → `kullanici-yonet` (yönetici + MFA + panel oturumu kontrolü) → Auth Admin API ile hesap → `kullanici_olustur_sunucu()` ile profil + rol alt tablosu → denetim kaydı. Profil yazılamazsa açılan Auth hesabı geri silinir.

## 4. Bağlantı kesintisi ve fiziksel manuel kontrol

- Sunucuya ulaşamayan denetleyici kart/QR doğrulamasını **durdurur**; hiçbir isteği otomatik onaylamaz.
- Kulübedeki manuel açma, buluttan bağımsız **yerel/kablolu** bir donanım kontrolüyle yapılabilmelidir. Bu bir donanım gereksinimidir; kablolama ve elektrik tasarımı bu yazılımın kapsamı dışındadır. Web panelindeki "Manuel aç" düğmesi bulut bağlantısı gerektirir; acil durumda tek yol bu düğme **olmamalıdır**.
- Acil çıkış her koşulda yazılımdan bağımsızdır.
- Denetleyici yerel kayıt tutabiliyorsa, bağlantı gelince olayları benzersiz `olay_kimligi` ve gerçek `olay_zamani` ile `cevrimdisi_aktar` üzerinden gönderir; tekrar aktarım idempotenttir, eski kayıt ezilmez. Simülatör bu akışı gösterir (bkz. [donanim-simulatoru.md](donanim-simulatoru.md)).

## 5. Zaman

Veritabanı `timestamptz` (UTC) saklar. "Bugün", çalışma saatleri ve arayüz gösterimi `Europe/Istanbul` ile hesaplanır.
