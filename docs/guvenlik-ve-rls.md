# Güvenlik, Kimlik Doğrulama ve RLS

> Bu sistem **demo/test** amaçlıdır. Aşağıdaki kontroller gerçek bir güvenlik operasyonu için
> sertifikalı veya denetlenmiş değildir; amaç doğru mimariyi göstermek ve savunabilmektir.

## 1. Güven sınırları

| Bileşen | Güvenilir mi? | Neden |
|---|---|---|
| Web paneli (tarayıcı), mobil uygulama | **Hayır** | Kod kullanıcının cihazında çalışır; değiştirilebilir. Yalnızca `publishable/anon` anahtarını taşır. |
| Donanım simülatörü / denetleyici | Kısmen | Denetleyici anahtarıyla kimlik doğrular; ama karar veremez, yalnızca olay bildirir. |
| Edge Functions | Evet | Supabase ortamında çalışır; `service_role` yalnızca burada bulunur. |
| PostgreSQL (RLS, kısıtlar, fonksiyonlar) | Evet | Son karar ve bütünlük burada uygulanır. |

Tüm yetki kararları veritabanında (RLS + `security definer` fonksiyonlar) ve Edge Function'larda verilir. React bileşenlerinde butonu gizlemek yalnızca kullanıcı deneyimidir.

## 2. Roller

| Rol (Postgres) | Kim | Ne yapabilir |
|---|---|---|
| `anon` | Oturum açmamış istemci | Hiçbir tabloya erişemez, hiçbir RPC çalıştıramaz. |
| `authenticated` | Oturum açmış her kullanıcı | Yalnızca RLS'in izin verdiği satırları **okur**; yazma yalnızca kendini doğrulayan RPC'lerle. |
| `service_role` | Edge Functions | Cihaz geçidi ve panel oturumu açılışı gibi sunucu işlemleri; değiştirilemez kayıtları yine de güncelleyemez/silemez. |

Uygulama rolleri `kullanicilar.kullanici_turu` ile belirlenir ve veritabanı yardımcıları ile değerlendirilir:

| Yardımcı | Doğru olduğu durum |
|---|---|
| `yonetici_mi()` | Aktif yönetici **ve** JWT `aal = aal2` (MFA) **ve** geçerli panel oturumu |
| `aktif_terminal_id()` / `guvenlik_mi()` | Aktif güvenlik görevlisi **ve** eşleştirilmiş, iptal edilmemiş terminal cihazından açılmış **ve** süresi dolmamış panel oturumu |
| `panel_oturumu_gecerli()` | JWT'deki `session_id` için Auth oturumu hâlâ var, panel oturumu kapanmamış ve son etkinlik ≤ 5 dk |

## 3. RLS politikaları (rol bazında)

Tüm `public` tablolarında RLS etkindir. Yazma politikası **hiç yoktur** (= yazma yasak).

| Tablo | Öğrenci / Personel | Güvenlik (terminalde) | Yönetici (MFA) |
|---|---|---|---|
| `kullanicilar`, rol alt tabloları | Kendi satırı | Kendi satırı | Tümü |
| `kartlar`, `araclar`, `arac_izinleri`, `kayip_kart_bildirimleri` | Kendine ait | Kendine ait | Tümü |
| Envanter (turnike, okuyucu, bariyer, terminal, kapı yetkileri, ziyaretçi kartları, kapı komutları) | — | Tümü (tüm kampüs) | Tümü |
| `donanim_denetleyicileri`, `terminal_cihazlari` (özet sütunları hariç) | — | — | Tümü |
| `ziyaretciler`, `ziyaretler` | — | — (yalnız RPC ile asgari bilgi) | Tümü (telefon, T.C. dahil) |
| `erisim_kayitlari` | Kendi kayıtları (aktif dönem) | **Yalnızca bugün** (İstanbul), tüm kampüs | Tümü, tüm dönemler |
| `plaka_okuma_kayitlari`, `supheli_gecis_uyarilari` | — | Bugün | Tümü |
| `denetim_kayitlari` | — | — | Tümü |
| `calisma_saatleri`, `qr_rol_ayarlari`, `sistem_ayarlari` (proje ref hariç), `demo_donemleri` | Okuma | Okuma | Okuma (değişiklik RPC ile) |
| `qr_kodlari`, `qr_challengeleri` | — | — | — |

Ziyaretçi kişisel verileri için **sütun bazlı** koruma: güvenlik görevlisi `ziyaretciler` tablosunu hiç okuyamaz; `ziyaretci_ara()` ve `acik_ziyaretleri_ara()` RPC'leri yalnızca ad, soyad, kurum, neden, ziyaret edilen kişi/birim döndürür. Telefon ve T.C. kimlik no bu fonksiyonların çıktısında **yoktur** (testle doğrulanır). Dışa aktarma fonksiyonu da bu alanları içermez.

## 4. Kimlik doğrulama

- E-posta + parola (Supabase Auth). **Açık kayıt kapalı** (`enable_signup = false`, yerel yapılandırma); bulut projesinde bu ayar panelden elle kapatılır (bkz. [yayinlama.md §1](yayinlama.md)). Hesaplar seed veya yönetici tarafından oluşturulur. Rol kaydı olmayan bir Auth hesabı (ör. açık kayıtla oluşmuşsa) hiçbir veriye erişemez: tüm yetki yardımcıları `kullanicilar` satırını ve `aktif` bayrağını kontrol eder.
- **Pasif kullanıcı:** yönetici pasife aldığında uygulama verisi kapanır, oturumlar silinir ve Auth hesabı ~100 yıl engellenir (`banned_until`; `'infinity'` Auth sunucusu tarafından okunamadığı için sonlu tarih kullanılır). Giriş denemesi `user_banned` döner.
- Parola politikası: en az 10 karakter, küçük harf + büyük harf + rakam.
- **Parolamı Değiştir:** Edge Function mevcut parolayı sunucuda doğrular, ardından yeni parolayı ayarlar. Parola loglanmaz, istemcide saklanmaz.
- **Yönetici MFA (TOTP) zorunlu:** Supabase TOTP ücretsiz planda kullanılabilir. Yönetici panel oturumu yalnızca `aal2` Auth oturumundan açılır; `yonetici_mi()` her çağrıda JWT `aal` değerini kontrol eder. MFA'sız yönetici JWT'si hiçbir yönetici verisini okuyamaz/yazamaz.
- Güvenlik, öğrenci ve personel için MFA zorunlu değildir.

## 5. 5 dakika hareketsizlik

Arayüz zamanlayıcısına bırakılmaz:
1. Panel oturumu, Supabase Auth oturum kimliğine (`session_id`) bağlı `panel_oturumlari` satırıdır.
2. İstemci kullanıcı etkinliği oldukça `panel_etkinligi_bildir()` çağırır (en fazla ~30 sn'de bir).
3. Her korumalı okuma/yazma `panel_oturumu_gecerli()` ile `son_etkinlik > now() − 5 dk` koşulunu kontrol eder. Süre geçmişse veri dönmez, işlem `42501` ile reddedilir.
4. Süresi dolmuş oturumda `panel_etkinligi_bildir()` panel oturumunu kapatır ve **Auth oturumunu siler**; yenileme belirteci de geçersizleşir.
5. Kapanmış panel oturumu yeniden açılamaz; yeni panel oturumu yalnızca son 10 dakikada oluşturulmuş yeni bir Auth oturumundan açılabilir → kullanıcı **yeniden giriş yapmak zorundadır**.

Not: Supabase'in proje düzeyindeki "inactivity timeout" özelliği ücretli plandadır; bu tasarım ona ihtiyaç duymaz.

## 6. Güvenlik terminali doğrulaması

Amaç: güvenlik görevlisinin yalnızca Kuzey/Güney kulübesindeki yetkili bilgisayardan panel açabilmesi.

1. **Eşleştirme (yönetici kontrollü):** Yönetici panelinde terminal için tek kullanımlık, 10 dk geçerli bir eşleştirme kodu üretilir (veritabanında yalnızca özeti tutulur).
2. Kulübe bilgisayarındaki tarayıcı Web Crypto ile **dışa aktarılamaz (non-extractable)** bir ECDSA P-256 anahtar çifti üretir, özel anahtarı IndexedDB'de saklar ve açık anahtarı kodla birlikte `terminal-eslestir` Edge Function'ına gönderir.
3. **Giriş:** Görevli e-posta/parola ile giriş yapar. Tarayıcı, `session_id | zaman damgası` değerini cihazın özel anahtarıyla imzalar. Edge Function imzayı kayıtlı açık anahtarla doğrular, zaman damgasının ≤ 60 sn olduğunu ve `session_id`'nin JWT ile eşleştiğini kontrol eder ve `panel_oturumu_baslat_sunucu()` ile terminale bağlı panel oturumunu açar.
4. Bundan sonra kapsam `aktif_terminal_id()` ile **sunucuda** belirlenir; istemcinin gönderdiği bir "terminal" parametresine güvenilmez.
5. Yönetici cihazı istediği an iptal edebilir; o cihazdaki açık oturumlar hemen geçersizleşir.

**Sınırlar:** Tarayıcı tabanlı bir uygulama fiziksel cihazı %100 kesinlikle tanıyamaz. Non-extractable anahtar, anahtarın kopyalanmasını zorlaştırır ama aynı bilgisayara erişimi olan biri (ör. tarayıcı profilini kullanan) imza üretebilir; işletim sistemi yöneticisi düzeyindeki bir saldırgana karşı garanti vermez. IP adresi, User-Agent veya bir frontend değişkeni kimlik kanıtı olarak **kullanılmaz**. Üretim ortamında kurumsal cihaz yönetimi (MDM), donanım tabanlı anahtar (TPM/WebAuthn platform doğrulayıcısı) ve ağ segmentasyonu gerekir; bu demo kapsamının dışındadır.

## 7. Donanım denetleyicisi kimliği

Her kampüs girişinin denetleyicisi (simülatör) yönetici panelinden üretilen bir anahtarla `cihaz-gecidi` Edge Function'ına bağlanır. Veritabanında yalnızca anahtarın sha256 özeti tutulur. Denetleyici yalnızca **kendi girişindeki** okuyucu/bariyer adına olay gönderebilir (veritabanında kontrol edilir) ve karar veremez; kararı veritabanı verir. Kart UID'si okuyucudan düz metin gelir: gerçek kurulumda kart klonlamaya karşı şifreli kart teknolojileri (ör. DESFire) gerekir — bu demo bunu iddia etmez.

## 8. QR güvenliği

| Önlem | Uygulama |
|---|---|
| Kişisel veri yok | QR içeriği `USS1:<48 hex rastgele>` (mobil) veya `USSC1:<challenge_id>:<nonce>` (cihaz). Ad, numara, e-posta yoktur. |
| Kısa ömür | `sistem_ayarlari.qr_gecerlilik_saniye` (30 sn). |
| Tek kullanım / replay | Kullanım işareti tek bir koşullu `UPDATE ... WHERE kullanim_zamani IS NULL` ile atomik konur; ikinci okuma `qr_tekrar_kullanim` ile reddedilir ve kaydedilir. Kullanıcının yeni QR'si önceki geçerli QR'yi anında geçersiz kılar. |
| Sunucuda doğrulama | Belirteçler veritabanında yalnızca sha256 özeti olarak bulunur; karar `qr_okutma_degerlendir()` / `qr_challenge_yanitla()` içinde verilir. |
| Cihaz kimliği | Mobil QR'yi okuyan okuyucu, kimliği doğrulanmış denetleyiciye ait olmalıdır; challenge yalnızca doğrulanmış denetleyici tarafından üretilir ve o okuyucuya bağlıdır. |
| Rol ayarı | `qr_rol_ayarlari` yönetici panelinden değiştirilir; hem QR üretiminde hem doğrulamada kontrol edilir. |

## 9. Şüpheli geçiş uyarıları

`erisim_kayitlari` üzerindeki `AFTER INSERT` tetikleyicisi her ret kaydında çalışır; istemci atlatamaz. Aynı kullanıcı (bilinmiyorsa aynı kart UID'si) için olay zamanına göre son 3 denemenin 20 sn içinde ve hepsinin ret olması durumunda — aynı anahtar için pencerede daha önce uyarı yoksa — `supheli_gecis_uyarilari` satırı oluşturulur ve `realtime.send()` ile özel `guvenlik:uyarilar` Broadcast kanalına yayınlanır. Kanalı yalnızca geçerli güvenlik terminali oturumu veya yönetici dinleyebilir (`realtime.messages` RLS politikası). Eşik ve pencere `sistem_ayarlari`'ndadır.

## 10. Gizli bilgiler

- `service_role`/secret anahtarı yalnızca Edge Function ortamındadır; web, mobil ve simülatör paketlerine girmez.
- `.env` dosyaları `.gitignore`'dadır; `.env.example` yalnızca değişken adlarını içerir.
- Eşleştirme kodu, denetleyici anahtarı, QR belirteci ve nonce'lar veritabanında yalnızca **özet** olarak saklanır; düz değer yalnızca üretildiği yanıtta bir kez döner.

## 11. Herkese açık demo için ek önlemler

- Açık kayıt kapalı; anon rol hiçbir veriye erişemez.
- Supabase Auth hız sınırları (giriş denemeleri) etkin; QR üretiminde kullanıcı başına dakikada 12 istek sınırı.
- Demo hesapları yalnızca sahte veriye erişir; arayüzde ve dokümantasyonda "gerçek veri girmeyin" uyarısı bulunur.
- **Yönetici kimlik bilgisi koruması:** demo parolası herkese açık olduğundan demo sıfırlama yönetici parolasını ve MFA faktörlerini korur; proje sahibi canlı yayından önce TOTP kaydeder ve parolayı değiştirir. Güvenlik hesapları herkese açık parolaya rağmen yalnızca yöneticinin eşleştirdiği terminalden panel açabilir.
- **Web güvenlik başlıkları** (`apps/web/vercel.json`): CSP (`script-src 'self'`, `connect-src` yalnızca `*.supabase.co` ve demo simülatör sağlık kontrolü için `http://127.0.0.1:5181`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, HSTS, `noindex`.
