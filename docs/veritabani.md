# Veritabanı Tasarımı

> Ortam: **yalnızca demo/test**. Tüm veriler sahtedir.
> ER diyagramı: [`er-diyagrami.mmd`](er-diyagrami.mmd) (Mermaid; GitHub ve VS Code'da görüntülenir).
> Migration dosyaları: [`supabase/migrations/`](../supabase/migrations/)

## 1. Tasarım ilkeleri

| İlke | Uygulama |
|---|---|
| Tek veritabanı | Supabase PostgreSQL 17. Başka veri deposu yok. |
| İsimlendirme | Tüm tablo, sütun, enum, index, constraint, trigger ve SQL fonksiyonları Türkçe ASCII `snake_case`. |
| Anahtarlar | Tüm birincil anahtarlar `uuid`. `kullanicilar.kullanici_id` = `auth.users.id`. Envanter kimlikleri deterministiktir: `md5('turnike:K-T1')::uuid`. |
| Zaman | Tüm zaman alanları `timestamptz` (UTC saklanır). Karar ve "bugün" hesapları `sistem_ayarlari.saat_dilimi` = `Europe/Istanbul` ile yapılır. |
| Bütünlük önce veritabanında | Tek rol, tek aktif kart, tek kalıcı plaka, çakışmayan araç izni, terminal kapsamı ve değiştirilemez kayıtlar **PostgreSQL kısıtları/tetikleyicileriyle** zorlanır; arayüz yalnızca kolaylık sağlar. |
| Yazma yolu | İstemci rollerinin (`anon`, `authenticated`) hiçbir tabloya INSERT/UPDATE/DELETE yetkisi yoktur. Tüm yazmalar rol, oturum ve terminal doğrulayan `security definer` fonksiyonlardan geçer. |
| Silme yerine pasifleştirme | Kullanıcı, kart ve araç izni silinmez; durumu değişir. Geçmiş erişim kayıtları korunur. |
| Gereksiz JSONB yok | Yalnızca `denetim_kayitlari.ayrintilar` (işleme göre değişen meta veri) ve `terminal_cihazlari.acik_anahtar_jwk` (standart JWK biçimi) JSONB'dir. |

## 2. Migration sırası

| # | Dosya | İçerik |
|---|---|---|
| 01 | `20261209100000_temel_tipler.sql` | `pgcrypto`, `btree_gist`; enum tipleri; `sistem_ayarlari`; `demo_donemleri`; ortak yardımcılar |
| 02 | `..100100_kullanicilar.sql` | `kullanicilar` + 4 rol alt tablosu; tek rol kısıtları |
| 03 | `..100200_envanter.sql` | Denetleyiciler, turnikeler, okuyucular, bariyerler, terminaller, terminal kapı yetkileri, terminal cihazları |
| 04 | `..100300_kart_arac_ziyaretci.sql` | Kartlar, ziyaretçi kartları, araçlar, araç izinleri, ziyaretçiler, ziyaretler, kayıp kart bildirimleri |
| 05 | `..100400_kayitlar.sql` | `erisim_kayitlari`, `plaka_okuma_kayitlari`, `denetim_kayitlari`, `supheli_gecis_uyarilari`; append-only ve hash zinciri; şüpheli geçiş tetikleyicisi |
| 06 | `..100500_oturum_qr_ayar.sql` | Panel oturumları, kapı komutları, çalışma saatleri, QR rol ayarları, QR kodları, QR challenge'ları |
| 07 | `..100600_envanter_verileri.sql` | 8 turnike / 16 okuyucu / 5 bariyer / 2 terminal / 2 denetleyici (kalıcı veri) |
| 08 | `..100700_yetki_fonksiyonlari.sql` | `yonetici_mi()`, `aktif_terminal_id()`, panel oturumu yaşam döngüsü, çalışma saati kontrolü |
| 09 | `..100800_erisim_motoru.sql` | Kart / plaka / QR (iki yön) karar motoru |
| 10 | `..100900_islem_fonksiyonlari.sql` | Güvenlik, yönetici, kullanıcı ve cihaz geçidi RPC'leri |
| 11 | `..101000_rls_ve_yetkiler.sql` | RLS, tablo ve fonksiyon yetkileri, Realtime yayın ve kanal politikası |
| 12 | `..101100_demo_verileri.sql` | Demo veri yükleme ve demo sıfırlama |
| 13 | `..110000_bariyer_yonleri.sql` | Bariyer yön ataması, ters yön engeli, sıfırlamanın atamayı geri yüklemesi |
| 14 | `..120000_kullanici_yonetimi.sql` | Kullanıcı oluşturma/düzenleme, içe aktarma denetimi, parola doğrulama ve deneme sınırı (`parola_denemeleri`) |
| 15 | `..120100_uyari_kisi_adi.sql` | Şüpheli geçiş yayınına kişi adı |
| 16 | `..130000_denetleyici_kurulum.sql` | Denetleyici anahtarı için yalnızca sunucu (yerel kurulum) fonksiyonu |
| 17 | `..130100_fiziksel_olay_bayragi.sql` | Fiziksel düğme olaylarında `cevrimdisi` bayrağı olaydan gelir |
| 18 | `..130200_uyari_pencere_duzeltmesi.sql` | Düzeltme: yinelenen uyarı kontrolünde pencere üst sınırı |
| 19 | `..130300_sifirlama_kilit_azaltma.sql` | Sıfırlama yalnızca değişen satırları günceller |
| 20 | `..130400_sinyal_kilit_duzeltmesi.sql` | Düzeltme: sinyal kilitli satırı beklemez (deadlock önleme) |
| 21 | `..140000_mobil_gecmis.sql` | Mobil: kullanıcının kendi geçiş geçmişi (`gecis_gecmisim`) |
| 22 | `20261210100000_hesap_engelleme.sql` | Düzeltme: pasif hesap Auth'ta sonlu tarihle engellenir (`'infinity'` Auth sunucusunda 500 veriyordu); yönetici pasifleştirmesi Auth hesabını da engeller |
| 23 | `20261210100100_yonetici_kimlik_korumasi.sql` | Güvenlik: demo sıfırlama yönetici parolasını ve MFA faktörlerini korur (canlı demoda hesap ele geçirmeyi önler) |

**Geri alma / onarım yaklaşımı:** Migration'lar ileri yönlüdür (Supabase CLI standardı). Uygulanmış bir migration düzenlenmez; düzeltme yeni bir migration ile yapılır. Demo ortamında şemanın tamamen yeniden kurulması gerekirse `supabase db reset` (yerel) veya — yalnızca demo projesinde, açık onayla — uzak şemanın temizlenip migration'ların yeniden uygulanması yoluna gidilir. Değiştirilemez kayıt tabloları bilinçli olarak `TRUNCATE`'e de kapalıdır; tam şema sıfırlaması bu nedenle tablo düzeyinde değil şema düzeyinde yapılır.

## 3. Tablolar ve veri sözlüğü

Kısaltmalar: **PK** birincil anahtar · **FK** yabancı anahtar · **UK** benzersiz · **NN** boş olamaz.

### 3.1 Kullanıcılar ve roller

#### `kullanicilar` — ortak hesap bilgileri
| Sütun | Tip | Kısıt | Açıklama |
|---|---|---|---|
| `kullanici_id` | uuid | PK, FK → `auth.users.id` | Supabase Auth kimliği ile aynı değer |
| `eposta` | text | NN, UK, küçük harf + biçim CHECK | Üniversitenin verdiği e-posta = hesap kimliği |
| `ad`, `soyad` | text | NN, 1–100 karakter | |
| `kullanici_turu` | `kullanici_turu` | NN | `ogrenci` · `personel` · `guvenlik` · `yonetici` — **tek rol** |
| `aktif` | boolean | NN | Pasif kullanıcı geçiş yapamaz, giriş yapamaz |
| `pasif_tarihi` | timestamptz | CHECK: aktif ⇔ null | |
| `olusturma_tarihi`, `guncelleme_tarihi` | timestamptz | NN | |

Ek kısıt: `UNIQUE (kullanici_id, kullanici_turu)` — alt tabloların bileşik FK hedefi.

#### `ogrenciler`, `personeller`, `guvenlikler`, `yoneticiler` — rol alt tabloları
Her biri `kullanici_id` (PK) ve sabit değerli `kullanici_turu` sütunu taşır:

| Tablo | Özel sütunlar |
|---|---|
| `ogrenciler` | `ogrenci_no` (UK, 6–12 rakam), `fakulte`, `bolum`, `sinif` (1–7) |
| `personeller` | `personel_no` (UK), `personel_turu` (`akademik`/`idari`/`hizmet`), `birim_adi` (metin; ayrı `birimler` tablosu istenmedi), `unvan` |
| `guvenlikler` | `sicil_no` (UK). Kuzey/Güney ataması **yoktur**; kapsamı giriş yapılan terminal belirler. |
| `yoneticiler` | `sicil_no` (UK), `unvan` |

### 3.2 Envanter

| Tablo | Önemli sütunlar | Kısıtlar |
|---|---|---|
| `donanim_denetleyicileri` | `kod`, `kampus_girisi` (UK), `anahtar_ozeti` (sha256), `son_sinyal_zamani` | Her girişte bir denetleyici. Simülatör (ileride ESP32/RPi) bu kimlikle bağlanır. |
| `turnikeler` | `kod` (UK, ör. `K-T1`), `kampus_girisi`, `sira_no`, `aktif`, `baglanti_durumu`, `son_acilma_zamani` | `UNIQUE(kampus_girisi, sira_no)` |
| `kart_okuyuculari` | `turnike_id` (FK), `kod` (ör. `K-T1-DIS`), `taraf` (`dis`/`ic`), `yon` (`giris`/`cikis`) | `UNIQUE(turnike_id, taraf)`, `UNIQUE(turnike_id, yon)`, CHECK dış⇔giriş |
| `arac_bariyerleri` | `kod` (ör. `K-B1`), `kampus_girisi`, `islev` (`giris`/`cikis`/`cift_yonlu`/`bilinmiyor`), `aciklama` | Bariyerler tek yönlüdür. Atama: **K-B1 giriş, K-B2 çıkış, K-B3 giriş, G-B1 giriş, G-B2 çıkış**. Ters yönlü geçiş kaydı tetikleyiciyle reddedilir. Yönetici değiştirebilir. |
| `guvenlik_terminalleri` | `kod` (`KUZEY_TERMINAL`, `GUNEY_TERMINAL`), `kampus_girisi` (UK) | |
| `terminal_kapi_yetkileri` | `terminal_id`, `turnike_id` **veya** `bariyer_id` | CHECK tam olarak biri dolu; bir kapı tek terminale bağlı (partial unique); tetikleyici: kapı terminal ile aynı girişte olmalı |
| `terminal_cihazlari` | `terminal_id`, `cihaz_adi`, `eslestirme_kodu_ozeti`, `acik_anahtar_jwk`, `aktiflestirme_tarihi`, `iptal_tarihi` | Eşleştirme kodu tek kullanımlık ve 10 dk; aktif cihazda kod özeti null olmalı (CHECK) |

Başlangıç envanteri: Kuzey 4 turnike (8 okuyucu) + 3 bariyer; Güney 4 turnike (8 okuyucu) + 2 bariyer → **8 turnike, 16 okuyucu, 5 bariyer**.

Yaya turnikelerinde giriş ve çıkış aynı turnikenin iki ayrı okuyucusuyla yapılır. Araç bariyerleri ise **tek yönlüdür** (ayrı giriş ve çıkış bariyerleri).

### 3.3 Kartlar, araçlar, ziyaretçiler

| Tablo | Önemli sütunlar | Kısıtlar / kurallar |
|---|---|---|
| `kartlar` | `kart_uid` (UK, 8–20 hex), `kullanici_id` (FK, NN), `durum` (`aktif`/`kayip`/`hasarli`/`degistirildi`/`iptal`), `pasif_tarihi` | **Partial unique index** `(kullanici_id) WHERE durum='aktif'`; pasif kart yeniden aktif olamaz; UID ve sahip değiştirilemez |
| `ziyaretci_kartlari` | `kart_uid` (UK), `etiket` (UK, ör. `ZK-K-01`), `kampus_girisi`, `aktif` | Kalıcı kartlardan ayrı tablo; UID iki tablo arasında da benzersiz (tetikleyici) |
| `araclar` | `kullanici_id` (FK, **UK**), `plaka` (UK, normalize + TR biçim CHECK) | **Tek kalıcı plaka** = `UNIQUE(kullanici_id)` |
| `arac_izinleri` | `arac_id`, `baslangic_zamani`, `bitis_zamani`, `iptal_zamani`, `iptal_nedeni` | CHECK bitiş > başlangıç; **EXCLUDE (gist)**: aynı aracın iptal edilmemiş izinleri çakışamaz |
| `ziyaretciler` | `ad`, `soyad`, `telefon`?, `tc_kimlik_no`?, `kurum_adi`?, `tekrarlayan` | Telefon ve T.C. **isteğe bağlı** (veri minimizasyonu); yalnızca yönetici okuyabilir |
| `ziyaretler` | `ziyaretci_id`, `gelis_nedeni` (NN), `neden_detayi` (NN, ≥3), `ziyaret_edilen_kisi`/`birim` (en az biri), `ziyaretci_karti_id`, `giris_zamani`, `cikis_zamani` | Her geliş ayrı satır; bir ziyaretçinin ve bir geçici kartın **aynı anda tek açık** ziyareti olabilir (partial unique) |
| `kayip_kart_bildirimleri` | `kullanici_id`, `kart_id`, `aciklama` | Bildirim anında kart `kayip` olur |

### 3.4 Kayıtlar

#### `erisim_kayitlari` — tüm geçişlerin tek ortak kaydı
Yaya, araç ve ziyaretçi geçişleri **tek** tabloda tutulur; ayrı bir "araç geçiş kayıtları" tablosu yoktur.

| Grup | Sütunlar |
|---|---|
| Kimlik / sıra | `erisim_kaydi_id` (PK), `olay_kimligi` (UK — cihazın verdiği idempotentlik anahtarı), `sira_no` (UK, zincir sırası), `donem_id` (FK demo dönemi) |
| Zaman | `olay_zamani` (olayın gerçek zamanı), `kayit_zamani` (merkeze yazıldığı an) |
| Olay | `gecis_turu` (`yaya`/`arac`), `yon`, `sonuc` (`izin`/`ret`), `ret_nedeni`, `kaynak` (`kart`/`ziyaretci_karti`/`qr`/`plaka`/`manuel`/`fiziksel_manuel`), `kampus_girisi` |
| Nokta | `turnike_id`, `okuyucu_id`, `bariyer_id` |
| Kişi / nesne (hepsi nullable FK) | `kullanici_id`, `kart_id`, `ziyaretci_karti_id`, `ziyaret_id`, `arac_id` |
| Snapshot | `kart_uid_snapshot`, `plaka_snapshot` |
| Manuel işlem | `islem_yapan_guvenlik_id`, `terminal_id`, `manuel_neden`, `manuel_neden_detayi`, `istisna`, `cevrimdisi` |
| Bütünlük | `onceki_ozet`, `kayit_ozeti` |

CHECK kısıtları: ret ⇔ `ret_nedeni` dolu; yaya ⇒ turnike, araç ⇒ bariyer; `manuel` kaynağında görevli + terminal zorunlu; ziyaretçi girişinde (manuel/fiziksel) neden + detay zorunlu; `kart` kaynağında UID snapshot, `plaka` kaynağında plaka snapshot zorunlu.

#### Diğer kayıt tabloları
| Tablo | Amaç |
|---|---|
| `plaka_okuma_kayitlari` | Ham plaka okuması (okunan/normalize plaka, kaynak `manuel`/`otomatik`, güven skoru, kaynak cihaz). İlgili `erisim_kayitlari` satırına 1:1 bağlıdır. ANPR/LPR gelecekte buraya yazar. |
| `denetim_kayitlari` | Yönetim faaliyetleri (kart/araç/izin/ayar/terminal değişiklikleri, dışa aktarma, demo sıfırlama, panel oturumu açılışı). Append-only + hash zinciri. |
| `supheli_gecis_uyarilari` | 3 ardışık ret / 20 sn uyarıları. Tetikleyen erişim kaydına bağlı (UK). Append-only. |

### 3.5 Oturum, ayar ve QR

| Tablo | Amaç |
|---|---|
| `sistem_ayarlari` | Tek satır: `ortam_kodu` (yalnız `DEMO`), `supabase_proje_ref`, saat dilimi, hareketsizlik süresi (5 dk), şüpheli eşik (3) ve pencere (20 sn), QR geçerlilik (30 sn) |
| `demo_donemleri` | Demo sıfırlamada açılan veri dönemleri; tek aktif dönem (partial unique) |
| `calisma_saatleri` | ISO gün (1–7) başına açılış/kapanış ve `acik`. Başlangıç: her gün 07:00–22:00. Tatil takvimi yok (istenmedi). |
| `qr_rol_ayarlari` | Kullanıcı türü başına QR açık/kapalı (başlangıç: öğrenci ve personel açık) |
| `qr_kodlari` | Mobil dinamik QR: yalnız belirteç **özeti**, son geçerlilik, kullanım zamanı/okuyucu |
| `qr_challengeleri` | Okuyucunun gösterdiği challenge: nonce **özeti**, son geçerlilik, kullanan kullanıcı |
| `panel_oturumlari` | Supabase Auth oturum kimliğine bağlı web paneli oturumu; `son_etkinlik`, `kapanis_nedeni`, güvenlikte `terminal_cihaz_id` |
| `kapi_komutlari` | Terminal/QR kaynaklı açma komutları; denetleyici çeker ve tamamlandı bildirir (değiştirilebilir operasyon tablosu) |

## 4. Yabancı anahtarların gerekçesi

| İlişki | Neden |
|---|---|
| `kullanicilar.kullanici_id → auth.users.id` (`ON DELETE RESTRICT`) | Uygulama kullanıcısı her zaman bir Auth hesabına karşılık gelir; Auth hesabı silinerek geçmiş kayıtlar sahipsiz bırakılamaz. |
| Alt tablolar `(kullanici_id, kullanici_turu) → kullanicilar(kullanici_id, kullanici_turu)` | Bileşik FK, alt tablonun yalnızca uygun türdeki kullanıcıya bağlanmasını garanti eder (bkz. §5.1). |
| `kartlar.kullanici_id`, `araclar.kullanici_id` | Kalıcı kart ve plaka bir kişiye aittir. |
| `kart_okuyuculari.turnike_id` | Okuyucu fiziksel olarak bir turnikenin bir tarafıdır. |
| `terminal_kapi_yetkileri → terminal, turnike/bariyer` | Manuel açma kapsamı açıkça ve sorgulanabilir biçimde tutulur. |
| `ziyaretler.ziyaretci_id`, `ziyaretler.ziyaretci_karti_id` | Ziyaret bir kişiye ve (varsa) bir geçici karta aittir; kişi yeniden geldiğinde aynı ziyaretçi satırı kullanılır. |
| `erisim_kayitlari.*` (nullable) | Bilinen nesnelerle ilişki kurar ama **zorunlu değildir**: bilinmeyen kart, kayıtsız plaka ve geçersiz QR da kaydedilebilmelidir. |
| `plaka_okuma_kayitlari.erisim_kaydi_id` (UK) | Ham okuma ile karar kaydı 1:1; aynı araç geçişi iki ana tabloda tutulmaz. |
| `*_id → yoneticiler/guvenlikler` | İşlemi yapanın gerçekten o rolde olduğu FK ile garanti edilir. |

Tüm FK'ler `ON DELETE RESTRICT`'tir: geçmişe başvuran hiçbir satır kazara silinemez.

## 5. Kritik kuralların veritabanında uygulanışı

### 5.1 Tek rol
1. `kullanicilar.kullanici_turu` tek değerlidir; `kullanici_rolleri` gibi çoktan-çoğa tablo **yoktur**.
2. Her alt tablonun `kullanici_turu` sütunu `CHECK (kullanici_turu = 'ogrenci')` gibi sabittir ve `(kullanici_id, kullanici_turu)` bileşik FK'si ana tabloya gider. Öğrenci türündeki bir kullanıcıyı `personeller`'e eklemek FK ihlalidir.
3. `kullanici_turu` sonradan değiştirilemez (tetikleyici).
4. Ertelenmiş kısıt tetikleyicisi (`DEFERRABLE INITIALLY DEFERRED`) COMMIT anında her kullanıcının türüne uygun alt tablo satırı olduğunu doğrular; alt satırı olmayan kullanıcı oluşturulamaz, alt satır silinemez.

### 5.2 Tek aktif kart
`CREATE UNIQUE INDEX kartlar_kullanici_tek_aktif_uk ON kartlar (kullanici_id) WHERE durum = 'aktif';`
Kayıp/hasarlı/değiştirilmiş kart satırı silinmez, durum değiştirir; geçmiş erişim kayıtları kartı göstermeye devam eder. `kart_ata()` eski aktif kartı aynı transaction'da pasife alıp yenisini ekler. Pasif kart yeniden aktifleştirilemez (yalnızca demo sıfırlama, aynı transaction içinde ayarlanan özel bir bayrakla seed kartlarını geri getirir).

### 5.3 Tek kalıcı plaka
`araclar.kullanici_id UNIQUE`. Farklı araçla gelen kişi için güvenlik `kapi_manuel_ac(..., p_plaka)` ile **o geçişe özel** istisna verir; plaka yalnızca `erisim_kayitlari.plaka_snapshot` ve `istisna = true` olarak kaydedilir, `araclar`'a eklenmez.

### 5.4 Bilinmeyen kart UID'si
`erisim_kayitlari.kart_id` nullable bir FK'dir; okutulan UID her zaman `kart_uid_snapshot` sütununa yazılır. Tanınmayan UID için `kart_id = NULL`, `kullanici_id = NULL`, `sonuc = 'ret'`, `ret_nedeni = 'bilinmeyen_kart'` olur — FK hatası oluşmaz. Şüpheli geçiş sayımı bilinmeyen kartta UID üzerinden yapılır.

### 5.5 Kayıtların değiştirilemezliği
Üç katman:
1. **Yetki:** `anon`/`authenticated` tablolara yazamaz; `service_role`'den de `UPDATE`, `DELETE`, `TRUNCATE` geri alınmıştır.
2. **Tetikleyici:** `erisim_kayitlari`, `plaka_okuma_kayitlari`, `denetim_kayitlari`, `supheli_gecis_uyarilari` üzerinde satır düzeyi `BEFORE UPDATE OR DELETE` ve deyim düzeyi `BEFORE TRUNCATE` tetikleyicileri her değişikliği hata ile reddeder — tablo sahibi `postgres` için bile.
3. **Hash zinciri:** Her satırın `kayit_ozeti = sha256(onceki_ozet | satır içeriği)` değeri, danışma kilidi altında sıralı olarak hesaplanır. `kayit_zincirini_dogrula()` zinciri baştan sona yeniden hesaplar ve bozulan ilk satırı raporlar.

**Sınırlar (abartmadan):** Veritabanı sahibi veya süper kullanıcı düzeyindeki biri tetikleyiciyi devre dışı bırakıp satırı değiştirebilir, hatta tüm zinciri yeniden hesaplayabilir. Hash zinciri bu durumda **önleme değil tespit** sağlar ve yalnızca zincirin bir kopyası (ör. periyodik dışa aktarılan son özet) veritabanı dışında saklanırsa yeniden hesaplamaya karşı güçlüdür. Bu demo kapsamında harici çapa (anchor) yoktur; testlerde tetikleyiciyi devre dışı bırakıp yapılan bir değişikliğin doğrulama ile tespit edildiği gösterilir.

### 5.6 Terminal kapsamı
`kapi_manuel_ac()`, `guvenlik_plaka_kontrol()`, `ziyaretci_giris_kaydet()` ve `ziyaretci_cikis_kaydet()` önce `aktif_terminal_id()` ile **sunucuda doğrulanmış** terminali bulur, sonra `terminal_kapi_yetkileri` tablosunda kapının o terminale ait olduğunu kontrol eder. Yönetici oturumunun terminali olmadığından yönetici kapı açamaz.

### 5.7 Demo sıfırlama ve değiştirilemez kayıtlar
Sıfırlama erişim/denetim kayıtlarını silmez. Bunun yerine:
- Aktif `demo_donemleri` satırı kapanır, yeni dönem açılır; erişim kayıtları `donem_id` taşır ve arayüz/RLS varsayılan olarak aktif dönemi gösterir.
- Kişi, kart, araç, izin, ziyaret ve ayarlar seed değerlerine döner; değiştirilemez kayıtların başvurduğu, demo sırasında eklenmiş satırlar silinmez, pasife alınır.
- Sıfırlamanın kendisi `denetim_kayitlari`'na yazılır.

## 6. Index'ler

| Index | Neden |
|---|---|
| `erisim_kayitlari (olay_zamani desc)`, `(donem_id, olay_zamani desc)` | Günlük ve tarih aralıklı listeleme |
| `erisim_kayitlari (kullanici_id, olay_zamani desc)` | Mobil "geçiş geçmişim" ve şüpheli deneme sayımı |
| `erisim_kayitlari (kart_uid_snapshot, olay_zamani desc)` | Bilinmeyen kart şüpheli sayımı |
| `kartlar_kullanici_tek_aktif_uk` (partial unique) | Tek aktif kart kuralı |
| `ziyaretler_acik_*_uk` (partial unique) | Tek açık ziyaret / tek açık kart |
| `arac_izinleri_cakisma_ex` (gist exclusion) | Çakışan izin engeli |
| `kapi_komutlari (olusturma_zamani) WHERE durum='bekliyor'` | Denetleyicinin bekleyen komut sorgusu |

## 7. Saklama süresi

Gerçek ortama geçilmediği için sabit bir saklama süresi tanımlanmamıştır. Kayıtlar `olay_zamani`/`islem_zamani` ve `donem_id` ile bölümlenebilir yapıdadır; gelecekte kurumun veri sorumlusunun belirleyeceği süreler (ilgili mevzuata göre) yapılandırılabilir bir arşivleme/anonimleştirme işiyle uygulanabilir. Bu belge belirli bir yasal süre iddia etmez.
