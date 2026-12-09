# Test Planı ve Sonuçları

Bu belge yalnızca **gerçekten çalıştırılmış** testlerin sonuçlarını içerir. Çalıştırılmamış senaryolar "bekliyor" olarak işaretlidir.

## Çalıştırma

```powershell
npx supabase start
npx supabase test db
```

Veritabanı testleri: [`supabase/tests/database/01_butunluk_ve_erisim.test.sql`](../supabase/tests/database/01_butunluk_ve_erisim.test.sql) (pgTAP; her çalıştırma tek transaction içinde yapılır ve geri alınır).

## Son çalıştırma

| Tarih | Ortam | Sonuç |
|---|---|---|
| 2026-12-09 | Yerel Supabase (PostgreSQL 17, Docker), sıfırdan `db reset` sonrası | **129 / 129 geçti** |
| 2026-12-09 | Bulut demo projesi (`dvhvgyjzkykareoqdsnh`, eu-west-1) — transaction geri alındı, veri değişmedi | **129 / 129 geçti** |

## Senaryo durumu (belge §22)

| # | Senaryo | Katman | Durum |
|---|---|---|---|
| 1 | Geçerli kartla açık saatte giriş | DB | ✅ geçti |
| 2 | Pasif kart reddi ve kaydı | DB | ✅ geçti |
| 3 | Bilinmeyen UID, FK hatasız log | DB | ✅ geçti |
| 4 | İkinci aktif kart DB'de engellenir | DB | ✅ geçti |
| 5 | İkinci kalıcı plaka engellenir | DB | ✅ geçti |
| 6 | Kapalı saatte yaya/araç girişi reddi | DB | ✅ geçti |
| 7 | Kapalı saatte çıkış serbest | DB | ✅ geçti |
| 8 | Güvenlik istisnai giriş yapar, yönetici yapamaz | DB | ✅ geçti |
| 9 | Ziyaretçi nedeni/detayı zorunlu (çevrimiçi + çevrimdışı aktarım) | DB | ✅ geçti · arayüz/simülatör: bekliyor |
| 10 | Güvenlik telefon/T.C. göremez, yönetici görür | DB | ✅ geçti |
| 11 | Tekrar gelen ziyaretçiye yeni oturum | DB | ✅ geçti |
| 12 | Güvenlik yalnızca bugünü, yönetici tümünü görür | DB | ✅ geçti |
| 13 | Erişim/denetim kayıtları değiştirilemez (+ hash zinciri tespiti) | DB | ✅ geçti |
| 14 | Dışa aktarmada kişisel veri yok + denetim kaydı | DB | ✅ geçti · CSV/Excel dosya üretimi: bekliyor |
| 15 | 20 sn'de 3 ret → uyarı | DB | ✅ geçti · iki terminalde Realtime görünümü: bekliyor |
| 16 | Uyarı 10 sn'de kapanır, ses susturulur | Web | ⏳ bekliyor |
| 17 | Kuzey/Güney terminal kapsamı | DB | ✅ geçti |
| 18 | İki terminal tüm kapıları ve günlük logları görür | DB | ✅ geçti |
| 19 | Yönetici kapı açamaz | DB | ✅ geçti |
| 20 | Bağlantı kesintisinde otomatik doğrulama durur | Simülatör | ⏳ bekliyor (sunucu tarafı idempotent aktarım ✅) |
| 21 | QR süre aşımı ve replay reddi (iki yön) | DB | ✅ geçti · mobil/simülatör uçtan uca: bekliyor |
| 22 | 5 dk hareketsizlikte oturum sonu | DB | ✅ geçti · arayüz zamanlayıcısı: bekliyor |
| 23 | Yönetici MFA olmadan işlem yapamaz | DB | ✅ geçti · Auth TOTP akışı: bekliyor |
| 24 | Kullanıcı kendi parolasını değiştirir | Edge/Web/Mobil | ⏳ bekliyor |
| 25 | Demo sıfırlama yalnızca demo verisini döndürür | DB | ✅ geçti |
| 26 | Import önizleme, hata raporu, denetim | Web/Edge | ⏳ bekliyor |
| 27 | Kullanıcı yalnızca kendi geçmişini görür | DB | ✅ geçti · mobil arayüz: bekliyor |

Ek doğrulanan kurallar: tek rol (bileşik FK + ertelenmiş kısıt), kullanıcı türü değiştirilemez, pasif kart yeniden aktifleşmez, kart UID'si iki kart tablosu arasında benzersiz, olay idempotentliği, anti-passback yok, tek yönlü bariyerde ters yönlü geçiş engeli, denetleyici başka girişin okuyucusu adına olay gönderemez, kişisel cihazdan güvenlik paneli açılamaz, anon rol hiçbir tabloyu okuyamaz, istemci tablolara doğrudan yazamaz, kullanıcı pasifleştirmede kart/izin/oturum iptali, çalışma saati değişikliğinin karar motoruna anında yansıması.

## Bilinen sınırlar

- Bulutta testler CLI'nin sınırlı giriş rolüyle açılır; test dosyası bu yüzden `set local role postgres` kullanır. Bulut için `pgtap` eklentisi `extensions` şemasına kuruldu.
- `supabase db lint` yalnızca uyarı veriyor (metin→enum örtük dönüşümleri, kullanılmayan değişkenler). `kayit_zincirini_dogrula` için raporlanan "error", dinamik SQL kaynaklı bir yanlış alarm; fonksiyon testlerde doğru çalışıyor.
