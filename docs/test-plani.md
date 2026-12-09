# Test Planı ve Sonuçları

Bu belge yalnızca **gerçekten çalıştırılmış** testlerin sonuçlarını içerir. Çalıştırılmamış senaryolar "bekliyor" olarak işaretlidir.

## Çalıştırma

```powershell
npx supabase start
npx supabase test db
```

Veritabanı testleri: [`supabase/tests/database/01_butunluk_ve_erisim.test.sql`](../supabase/tests/database/01_butunluk_ve_erisim.test.sql) (pgTAP; her çalıştırma tek transaction içinde yapılır ve geri alınır).

Edge Function duman testi (yerel yığında, gerçek HTTP çağrılarıyla): [`supabase/tests/functions/duman-testi.mjs`](../supabase/tests/functions/duman-testi.mjs)

```powershell
node supabase/tests/functions/duman-testi.mjs
```

## Son çalıştırma

| Tarih | Ortam | Sonuç |
|---|---|---|
| 2026-12-09 | Yerel Supabase (PostgreSQL 17, Docker), sıfırdan `db reset` sonrası | **129 / 129 geçti** |
| 2026-12-09 | Bulut demo projesi (`dvhvgyjzkykareoqdsnh`, eu-west-1) — transaction geri alındı, veri değişmedi | **129 / 129 geçti** |
| 2026-12-09 | Edge Function duman testi, yerel yığın (Aşama 3 sonrası) | **42 / 42 geçti** (art arda iki çalıştırma) |
| 2026-12-09 | pgTAP (mobil geçmiş RPC testleri eklendikten sonra), yerel ve bulut | **131 / 131 geçti** (ikisi de) |
| 2026-12-09 | Mobil uygulama: tip kontrolü, expo-doctor (20/20), Android ve iOS JS paket derlemesi (`expo export`) | geçti |
| 2026-12-09 | Simülatör uçtan uca senaryoları (`simulator`: `npm run senaryolar`), yerel yığın | **32 / 32 geçti** |
| 2026-12-09 | pgTAP, simülatör çalışırken art arda 8 çalıştırma (kilit çakışması düzeltmesi sonrası) | **8 / 8 çalıştırma geçti** |
| 2026-12-09 | Web paneli, yerel yığın, tarayıcıda elle (bkz. §Web) | Aşağıdaki listede |
| 2026-12-09 | Bulutta dağıtılan fonksiyonlar: oturumsuz/yanlış kod/anahtarsız istek reddi (curl) | 401 / 400 / 401 — beklendiği gibi |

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
| 14 | Dışa aktarmada kişisel veri yok + denetim kaydı | DB + Web | ✅ geçti · Excel dışa aktarma tarayıcıda çalıştı (31 kayıt) ve denetim kaydı oluştu |
| 15 | 20 sn'de 3 ret → uyarı | DB + Simülatör + Web | ✅ geçti (Güney terminalinde Kuzey olayı için görsel uyarı tarayıcıda doğrulandı) |
| 16 | Uyarı 10 sn'de kapanır, ses susturulur | Web | ✅ uyarı Güney terminaline geldi ve 10 sn içinde kapandı (tarayıcı); ses susturma düğmesi mevcut, sesin kendisi otomatik test edilmedi |
| 17 | Kuzey/Güney terminal kapsamı | DB + Edge + Web | ✅ geçti (Güney terminalinde yalnız Güney kapılarında "Manuel aç"; G-B2 açıldı) |
| 18 | İki terminal tüm kapıları ve günlük logları görür | DB | ✅ geçti |
| 19 | Yönetici kapı açamaz | DB | ✅ geçti |
| 20 | Bağlantı kesintisinde otomatik doğrulama durur | Simülatör | ✅ geçti: kart ve QR "doğrulanamadı", kapı açılmaz; fiziksel düğme açar; kuyruk bağlantı gelince aktarılır; tekrar aktarım idempotent; gerçek olay zamanı korunur (otomatik senaryo + simülatör arayüzünde elle) |
| 21 | QR süre aşımı ve replay reddi (iki yön) | DB + Simülatör + Mobil | ✅ geçti · mobil uygulama (web önizlemesi): Akış 1 — uygulamanın QR'si simülatör okuyucusunda izin aldı, ikinci okutma "tekrar kullanım" ile reddedildi; Akış 2 — simülatörün challenge QR'si uygulamada yanıtlandı, simülatör turnikeyi açtı. Gerçek telefonda kamera ile tarama test edilmedi (bkz. sınırlar) |
| 22 | 5 dk hareketsizlikte oturum sonu | DB | ✅ geçti · arayüz zamanlayıcısı yazıldı, 5 dk bekleyen tarayıcı testi yapılmadı |
| 23 | Yönetici MFA olmadan işlem yapamaz | DB + Edge + Web | ✅ geçti (aal1 reddi, TOTP kaydı ve doğrulaması tarayıcıda) |
| 24 | Kullanıcı kendi parolasını değiştirir | Edge + Web + Mobil | ✅ geçti · mobil ekran sunucunun "Mevcut parola hatalı" yanıtını gösterdi |
| 25 | Demo sıfırlama yalnızca demo verisini döndürür | DB | ✅ geçti |
| 26 | Import önizleme, hata raporu, denetim | Edge + Web | ✅ sunucu: önizleme, satır hataları, kısmi aktarım, denetim kaydı · tarayıcı: CSV okuma, Türkçe başlık eşleştirme, sunucu doğrulama (aktarma düğmesi tarayıcıda tıklanmadı) |
| 27 | Kullanıcı yalnızca kendi geçmişini görür | DB + Mobil | ✅ geçti (RLS + `gecis_gecmisim` RPC testleri; mobil Geçmişim ekranı kendi QR/kart kayıtlarını listeledi) |

Ek doğrulanan kurallar: tek rol (bileşik FK + ertelenmiş kısıt), kullanıcı türü değiştirilemez, pasif kart yeniden aktifleşmez, kart UID'si iki kart tablosu arasında benzersiz, olay idempotentliği, anti-passback yok, tek yönlü bariyerde ters yönlü geçiş engeli, denetleyici başka girişin okuyucusu adına olay gönderemez, kişisel cihazdan güvenlik paneli açılamaz, anon rol hiçbir tabloyu okuyamaz, istemci tablolara doğrudan yazamaz, kullanıcı pasifleştirmede kart/izin/oturum iptali, çalışma saati değişikliğinin karar motoruna anında yansıması.

## Web (tarayıcıda elle doğrulananlar, 2026-12-09, yerel yığın)

- Yönetici girişi → TOTP kaydı → yönetici paneli; zincir doğrulaması "Sağlam".
- Terminal eşleştirme kodu üretimi → kulübe sayfasında eşleştirme → güvenlik görevlisi girişi (Güney terminali).
- Güvenlik panelinde tüm kampüs kapıları görünür; manuel açma yalnızca terminal kapsamında.
- Şüpheli geçiş: Kuzey'de 3 başarısız deneme → Güney terminalinde görsel uyarı, 10 sn'de kapandı.
- Manuel açma (neden + detay), ziyaretçi girişi (neden zorunlu), günlük kayıtlar.
- Yönetici: kullanıcı listesi/detayı, ayarlar, ziyaretçiler (telefon görünür), denetim kayıtları, Excel dışa aktarma.

## Aşama 3'te testlerin yakaladığı hatalar (düzeltildi)

- **Şüpheli geçiş yinelenen uyarı kontrolü** zaman penceresinin üst sınırını kontrol etmiyordu; daha sonraki bir uyarı, geçmiş zamanlı (çevrimdışı aktarılan) olayların uyarısını engelleyebiliyordu. → `20261209130200_uyari_pencere_duzeltmesi.sql`
- **Kilit çakışması (deadlock):** denetleyici sinyali girişteki tüm kapı satırlarını her 5 sn'de güncelliyordu; demo sıfırlama ile karşılıklı kilitlenebiliyordu. → sinyal artık kilitli satırı atlar ve yalnızca gerektiğinde yazar (`20261209130400_sinyal_kilit_duzeltmesi.sql`).
- Testler artık demo yöneticinin MFA kaydına dokunmaz (ayrı yerel test yöneticisi) ve simülatörün denetleyici anahtarını döndürmez.

## Mobil (web önizlemesinde elle, 2026-12-09, yerel yığın)

- Öğrenci girişi → dinamik QR (30 sn, otomatik yenileme) → Geçmişim → Hesabım (profil, kart, kayıp kart düğmesi) → Parolamı Değiştir.
- Güvenlik görevlisi hesabı mobil uygulamaya alınmadı ("Bu uygulama öğrenci ve personel içindir").
- **Test edilmedi:** gerçek telefonda kamera ile QR tarama, SecureStore (yalnızca telefonda çalışır; web önizlemesi localStorage kullanır), EAS derlemesi (Expo hesabı gerekir), kayıp kart bildirimi düğmesi (sunucu tarafı pgTAP ile testli).

## Bilinen sınırlar

- Bulutta testler CLI'nin sınırlı giriş rolüyle açılır; test dosyası bu yüzden `set local role postgres` kullanır. Bulut için `pgtap` eklentisi `extensions` şemasına kuruldu.
- `supabase db lint` yalnızca uyarı veriyor (metin→enum örtük dönüşümleri, kullanılmayan değişkenler). `kayit_zincirini_dogrula` için raporlanan "error", dinamik SQL kaynaklı bir yanlış alarm; fonksiyon testlerde doğru çalışıyor.
