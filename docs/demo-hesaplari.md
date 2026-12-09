# Demo Hesapları

> **Tamamen sahte veriler.** Bu sistem demo/test amaçlıdır; gerçek kişisel veri girmeyin.
> E-posta adresleri gerçekte kullanılamayan `.test` alan adındadır.

Ortak demo parolası: **`Demo.Kampus2026`**
"Demo Verilerini Başlangıç Durumuna Döndür" işlemi yönetici dışındaki demo parolalarını bu değere döndürür (yönetici parolası ve MFA kaydı korunur; bkz. aşağıda).

| Rol | E-posta | Ad Soyad | Not |
|---|---|---|---|
| Yönetici | `yonetici@demo-kampus.test` | Selin Aksoy | İlk girişte TOTP (Authenticator uygulaması) kaydı ister. MFA zorunlu. |
| Güvenlik | `guvenlik1@demo-kampus.test` | Kemal Arslan | Yalnızca eşleştirilmiş Kuzey/Güney terminalinden panel açabilir. |
| Güvenlik | `guvenlik2@demo-kampus.test` | Zeynep Koç | 〃 |
| Öğrenci | `ogrenci1@demo-kampus.test` | Ayşe Demir | Aktif kart `B0000004`. |
| Öğrenci | `ogrenci2@demo-kampus.test` | Mehmet Kaya | Eski kart `B0000005` kayıp; aktif kart `B0000015`. |
| Öğrenci (pasif) | `ogrenci3@demo-kampus.test` | Can Öztürk | Pasif hesap; giriş yapamaz, kartı `B0000006` iptal. |
| Akademik personel | `akademik1@demo-kampus.test` | Elif Şahin | Kart `C0000007`, araç `35ABC123` (geçerli izin). |
| İdari personel | `idari1@demo-kampus.test` | Murat Yıldız | Kart `C0000008`, araç `35DEF456` (izni sona ermiş). |
| Hizmet personeli | `hizmet1@demo-kampus.test` | Hatice Çelik | Kart `C0000009`. |

## Simülatörde kullanılabilecek örnek değerler

| Değer | Beklenen sonuç |
|---|---|
| Kart `B0000004` (giriş, 07:00–22:00) | İzin |
| Kart `B0000005` | Ret — pasif (kayıp) kart |
| Kart `FFFF0001` veya herhangi bir tanınmayan UID | Ret — bilinmeyen kart; 20 sn içinde 3 kez → şüpheli geçiş uyarısı |
| Ziyaretçi kartları `E0000101`–`E0000103` (Kuzey), `E0000201`–`E0000202` (Güney) | Açık ziyarete bağlıysa izin |
| Plaka `35ABC123` | İzin (geçerli araç izni) |
| Plaka `35DEF456` | Ret — araç izni yok |
| QR `USS1:DEMO-SURESI-DOLMUS` | Ret — süresi dolmuş QR |
| QR `USS1:DEMO-KULLANILMIS` | Ret — tekrar kullanım |

Geçerli QR'ler mobil uygulamada canlı üretilir ve 30 saniye geçerlidir.

## Yönetici MFA hakkında (herkese açık demo)

Demo yönetici hesabı tek olduğundan TOTP'yi ilk kaydeden kişinin cihazı geçerli olur. Bu yüzden canlı demoda proje sahibi, adresi paylaşmadan önce yönetici hesabına girip TOTP'yi kaydeder ve **yönetici parolasını değiştirir** (bkz. [yayinlama.md §2.1](yayinlama.md)).

Demo sıfırlama **yönetici hesabının parolasına ve MFA kaydına dokunmaz**; yalnızca öğrenci, personel ve güvenlik demo hesaplarının parolalarını `Demo.Kampus2026` değerine döndürür ve MFA faktörlerini temizler. (Önceki davranış yönetici parolasını da herkese açık değere döndürüp TOTP'yi siliyordu; canlı demoda hesabın ele geçirilmesine yol açabileceği için Aşama 5'te değiştirildi.) Yönetici parolası yalnızca hesap ilk kez oluşturulurken demo değerine ayarlanır.

Pasif hesaplar Auth düzeyinde de engellidir; giriş denemesi `user_banned` yanıtı alır.
