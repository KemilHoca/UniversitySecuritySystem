# Erişim Kuralları

Kurallar `supabase/migrations/20261209100800_erisim_motoru.sql` ve `..100900_islem_fonksiyonlari.sql`
içindeki fonksiyonlarda uygulanır. Kararı her zaman veritabanı verir; cihaz ve arayüz yalnızca sonucu gösterir.

## 1. Genel ilkeler

| Kural | Uygulama |
|---|---|
| Rol bazlı turnike kısıtı yok | Aktif kartı olan her üniversite mensubu 8 turnikenin tamamını kullanabilir. |
| Anti-passback yok | Aynı kartın art arda / farklı kapılarda okutulması tek başına ret nedeni değildir. |
| Her deneme kaydedilir | İzin ve ret dahil tüm denemeler `erisim_kayitlari`'na yazılır (bilinmeyen kart, kayıtsız plaka, geçersiz QR dahil). |
| Çıkış her zaman serbest | Çıkış yönündeki okuma (kapı pasif değilse) her saatte izinlidir. Fiziksel acil çıkış yazılımdan bağımsızdır. |
| Bağlantı yoksa otomatik onay yok | Sunucuya ulaşamayan okuyucu kart/QR'yi onaylamaz; yalnızca kulübedeki yerel/kablolu manuel kontrol çalışır. |
| İdempotentlik | Her olayın `olay_kimligi` vardır; aynı olay tekrar gönderilirse ilk karar döner, yeni satır oluşmaz. |

## 2. Çalışma saatleri

- `calisma_saatleri` tablosu, başlangıç: **haftanın 7 günü 07:00–22:00** (Europe/Istanbul).
- Yönetici panelinden gün bazında açılış/kapanış/açık-kapalı değiştirilir; değişiklik denetim kaydına yazılır ve karar motoruna anında yansır (sabit kod yok).
- Hem yaya turnikelerine hem araç bariyerlerine uygulanır.
- Kapalı saatte normal **giriş** reddedilir (`kapali_saat`); **çıkış** serbesttir.
- Güvenlik görevlisi kendi terminal kapsamındaki kapıda istisnai giriş verebilir (`kapi_manuel_ac`); kayıt `istisna = true` ile işaretlenir.
- Resmî tatil / özel kapanış takvimi yoktur (istenmedi).

## 3. Kart ile yaya geçişi — karar sırası

Giriş yönü için (ilk eşleşen kural uygulanır):

| # | Koşul | Sonuç |
|---|---|---|
| 1 | Okuyucu veya turnike pasif | ret `nokta_pasif` |
| 2 | Yön = çıkış | **izin** |
| 3 | UID hiçbir kalıcı/ziyaretçi kartıyla eşleşmiyor | ret `bilinmeyen_kart` |
| 4 | Kalıcı kart `aktif` değil (kayıp, hasarlı, değiştirildi, iptal) | ret `pasif_kart` |
| 5 | Kart sahibi pasif kullanıcı | ret `pasif_kullanici` |
| 6 | Ziyaretçi kartı pasif | ret `pasif_kart` |
| 7 | Ziyaretçi kartına bağlı açık ziyaret yok | ret `ziyaret_bulunamadi` |
| 8 | Çalışma saati dışında | ret `kapali_saat` |
| — | Aksi halde | **izin** |

Ziyaretçi kartıyla çıkışta açık ziyaret oturumu otomatik kapanır.

## 4. Araç geçişi

| # | Koşul | Sonuç |
|---|---|---|
| 0 | İstenen yön bariyerin yönüyle uyuşmuyor (ör. çıkış bariyerinde giriş) | işlem hata ile reddedilir, kayıt oluşmaz |
| 1 | Bariyer pasif | ret `nokta_pasif` |
| 2 | Yön = çıkış | **izin** |
| 3 | Plaka kayıtlı değil | ret `bilinmeyen_plaka` |
| 4 | Araç sahibi pasif | ret `pasif_kullanici` |
| 5 | Olay anını kapsayan, iptal edilmemiş `arac_izinleri` yok | ret `arac_izni_yok` |
| 6 | Çalışma saati dışında | ret `kapali_saat` |
| — | Aksi halde | **izin** |

- **Plaka kaynağı:** İlk sürümde güvenlik görevlisi plakayı terminalde **manuel** girer (`guvenlik_plaka_kontrol`). Kampüste plaka tanıma cihazı olduğu varsayılmaz. Gelecekteki ANPR/LPR, denetleyici üzerinden `plaka_okuma_degerlendir` ile `otomatik` kaynak ve güven skoru gönderebilir (adaptör sınırı hazır).
- Plaka normalize edilir (`35 abc-123` → `35ABC123`).
- Her plaka değerlendirmesi hem `erisim_kayitlari` (karar) hem `plaka_okuma_kayitlari` (ham okuma) satırı üretir; araç geçişi tek ana tabloda tutulur.
- Her kişinin en fazla bir kalıcı plakası olur. Farklı araçla gelen kişiye güvenlik o geçişe özel istisna verir (`kapi_manuel_ac` + `p_plaka`); ikinci plaka kaydedilmez.
- A Blok otoparkı için ayrı alan/izin/doluluk kuralı yoktur; kampüs bariyerinden geçiş izni yeterlidir.
- Ödeme / ücret takibi kapsam dışıdır.

## 5. Manuel açma (güvenlik terminali)

- Yalnızca eşleştirilmiş terminalden açılmış geçerli güvenlik oturumuyla ve yalnızca o terminalin `terminal_kapi_yetkileri` kapsamındaki kapılar için.
  - `KUZEY_TERMINAL`: K-T1…K-T4, K-B1 (giriş), K-B2 (çıkış), K-B3 (giriş)
  - `GUNEY_TERMINAL`: G-T1…G-T4, G-B1 (giriş), G-B2 (çıkış)
- Neden kategorileri: `Ziyaret`, `Görevli/Teknik İş`, `Teslimat`, `Diğer` + ek detay. Ziyaretçi dışındaki geçişlerde isteğe bağlıdır.
- Kayıt: işlemi yapan görevli, terminal, kapı, yön, zaman, neden; kapı için `kapi_komutlari`'na açma komutu yazılır.
- **Yönetici manuel açma yapamaz** (terminal oturumu yoktur → `42501`).

## 6. Ziyaretçiler

- Ziyaretçinin hesap açması veya uygulama yüklemesi gerekmez.
- Giriş (`ziyaretci_giris_kaydet`): geliş nedeni ve en az 3 karakterlik ek detay **zorunlu**; ziyaret edilen kişi veya birim zorunlu; telefon ve T.C. kimlik no isteğe bağlı. Giriş için bir kapı seçilir (kapı komutu + erişim kaydı) ve/veya geçici ziyaretçi kartı verilir.
- Tekrar gelen ziyaretçi aranıp seçilir; her geliş **yeni ziyaret oturumu**dur, geçmiş korunur.
- Çıkış (`ziyaretci_cikis_kaydet` veya ziyaretçi kartıyla çıkış okuyucusu): oturum kapanır, çıkış geçişi kaydedilir.
- Açık oturumlar yalnızca ziyaretçi çıkış işleminde aranır; güvenlik ana ekranında "kampüste bulunanlar" listesi veya toplam mevcut **gösterilmez**.
- Güvenlik yalnızca ad-soyad, kurum, neden, ziyaret edilen kişi/birim görür; telefon ve T.C. yalnızca yöneticiye açıktır.
- Bağlantı kesintisinde de neden zorunludur: çevrimdışı aktarılan ziyaretçi girişinde neden/detay yoksa olay reddedilir (`cevrimdisi_olaylari_aktar`).

## 7. QR ile geçiş

**Akış 1 — Mobil QR → okuyucu:**
1. Mobil uygulama `qr_kodu_olustur()` çağırır (rol QR'ye açık olmalı). Sunucu 30 sn geçerli, rastgele bir belirteç üretir; önceki geçerli QR'yi iptal eder.
2. Uygulama `USS1:<belirteç>` QR'sini gösterir (kişisel veri yok).
3. Okuyucu (simülatör) QR'yi okur, denetleyici kimliğiyle `cihaz-gecidi` → `qr_okutma_degerlendir()`.
4. Sunucu belirteci atomik olarak "kullanıldı" işaretler ve kart kurallarının aynısını (kullanıcı aktif mi, rol QR'ye açık mı, saat) uygular.

**Akış 2 — Okuyucu challenge QR → mobil:**
1. Okuyucu (simülatör) `qr_challenge_olustur()` ile 30 sn geçerli, okuyucuya bağlı challenge alır ve `USSC1:<id>:<nonce>` QR'sini ekranda gösterir.
2. Mobil uygulama QR'yi tarar ve oturum açmış kullanıcı olarak `qr_challenge_yanitla()` çağırır.
3. Sunucu nonce'u doğrular, challenge'ı tek kullanımlık işaretler, kararı verir; izin ise o turnike için kapı komutu üretir. Okuyucu komutu çekip açar.

Ret nedenleri: `qr_gecersiz`, `qr_suresi_doldu`, `qr_tekrar_kullanim`, `qr_rol_kapali` (+ kart ile aynı saat ve kullanıcı kuralları).

> Gerçek turnikelerde QR okuyucu/ekran bulunduğu varsayılmaz; QR akışları simülatörde gösterilir.

## 8. Şüpheli geçiş uyarısı

- Koşul: aynı kullanıcı (bilinmeyen kartta aynı UID) için **20 sn içinde 3 ardışık başarısız deneme**.
- Sunucu tarafında tetikleyici değerlendirir; uyarı `supheli_gecis_uyarilari`'na yazılır ve iki güvenlik terminaline Realtime Broadcast ile gider.
- Bildirim içeriği: Kuzey/Güney, turnike/bariyer kodu, yön, tarih-saat, ret nedeni, biliniyorsa kişi/kart.
- Görsel bildirim 10 sn sonra kendiliğinden kapanır; sesli uyarı görevli tarafından geçici susturulabilir. Susturma görsel bildirimi ve kayıtları etkilemez. Onay bekleyen görev değildir.

## 9. Bağlantı kesintisi

- Denetleyici sunucuya ulaşamazsa otomatik kart/QR doğrulamasını **durdurur** ve hiçbir isteği otomatik onaylamaz.
- Kulübedeki yerel/kablolu manuel kontrol (fiziksel düğme) buluttan bağımsız çalışmalıdır — bu bir **donanım gereksinimidir**; kablolama/elektrik tasarımı bu yazılım kapsamında değildir.
- Acil çıkış her koşulda sistemden bağımsızdır.
- Denetleyici yerel kayıt tutabiliyorsa, bağlantı gelince olayları benzersiz `olay_kimligi` ve gerçek `olay_zamani` ile `cevrimdisi_olaylari_aktar()` üzerinden gönderir. Tekrar aktarım idempotenttir; mevcut kayıt asla ezilmez (last-write-wins yok). Simülatör bu senaryoyu gösterir. Gerçek donanım yerel kayıt desteklemiyorsa bu olaylar merkeze ulaşmaz; bu sınır dokümante edilmiştir.

## 10. Örnek akışlar

| Senaryo | Sonuç |
|---|---|
| Ayşe Demir (öğrenci) 10:00'da K-T1 dış okuyucusunda kartını okutur | izin, `kaynak=kart` |
| Mehmet Kaya'nın kayıp bildirdiği eski kartı okutulur | ret `pasif_kart`; 20 sn'de 3 kez → iki terminalde uyarı |
| Tanınmayan UID `FFFF0001` | ret `bilinmeyen_kart`, `kart_id = null`, UID snapshot'ta |
| 22:40'ta giriş | ret `kapali_saat`; 22:45'te çıkış → izin |
| 35ABC123 izinli araç K-B1'den 08:35'te | izin + plaka okuma kaydı |
| 35DEF456 (izni sona ermiş) | ret `arac_izni_yok` |
| Kuzey görevlisi G-T1'i açmaya çalışır | `42501` — kapsam dışı |
| Yönetici herhangi bir kapıyı açmaya çalışır | `42501` |
