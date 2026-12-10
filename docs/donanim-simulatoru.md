# Donanım Simülatörü

> Gerçek turnike, bariyer, kart okuyucu, QR okuyucu/ekranı veya plaka tanıma cihazı **bağlı değildir** ve var olduğu varsayılmaz.
> Simülatör, bu cihazların yazılımla nasıl konuşacağını uçtan uca göstermek için vardır.

## 1. Temsil edilen envanter

| Giriş | Denetleyici | Turnikeler (okuyucular) | Araç bariyerleri |
|---|---|---|---|
| Kuzey | `KUZEY_DENETLEYICI` | K-T1…K-T4 → `K-Tn-DIS` (giriş), `K-Tn-IC` (çıkış) = 8 okuyucu | K-B1 giriş, K-B2 çıkış, K-B3 giriş |
| Güney | `GUNEY_DENETLEYICI` | G-T1…G-T4 → `G-Tn-DIS`, `G-Tn-IC` = 8 okuyucu | G-B1 giriş, G-B2 çıkış |
| **Toplam** | 2 | **8 turnike, 16 okuyucu** | **5 bariyer** |

Envanter dosyası: [`simulator/config/envanter.json`](../simulator/config/envanter.json). Veritabanındaki envanterle aynı olmalıdır.

## 2. Mimari ve adaptör sınırı

```mermaid
flowchart LR
  subgraph Sim["simulator (yerel, 127.0.0.1:5180)"]
    UI["Kontrol arayüzü"] --> C["Controller<br/>(Kuzey / Güney)"]
    C --> HW["GateHardware<br/>SimulatedGateHardware"]
    C --> PR["PlateReader<br/>SimulatedAnprReader"]
    C --> Q["OfflineQueue<br/>simulator/.veri/*.json"]
    C --> CC["CentralClient"]
  end
  CC -- "x-controller-code / x-controller-key" --> EF["Edge Function<br/>cihaz-gecidi"] --> DB[("PostgreSQL<br/>erişim motoru")]
```

| Arayüz | Sorumluluk | Gelecekteki gerçek uygulama |
|---|---|---|
| `GateHardware` | Kapıyı aç, durumunu bildir, fiziksel düğme olayını haber ver, yerel kayıt desteği (`supportsLocalLog`) | ESP32/Arduino (C/C++) veya Raspberry Pi (Python) kapı kartı; seri port / MQTT / HTTP adaptörü |
| `PlateReader` | Plaka okuması + güven skoru | ANPR/LPR kamera adaptörü. **Şu an yok**: plaka güvenlik terminalinde elle girilir |
| `CentralClient` | Merkezle tek iletişim noktası, zaman aşımı, ağ kesintisi simülasyonu | Aynı (donanım ağ geçidinde) |
| `OfflineQueue` | Çevrimdışı olayların kalıcı yerel kuyruğu | Kapı kartının yerel belleği (destekliyorsa) |

Denetleyici **karar vermez**: kart/QR/plaka olayını merkeze iletir, yalnızca merkezin `izin` kararıyla kapıyı açar.

## 3. Davranış

| Durum | Davranış |
|---|---|
| Kart okutma (çevrimiçi) | `cihaz-gecidi` → `kart_okutma_degerlendir()` → izin ise kapı açılır (4 sn sonra kapanır), ret ise açılmaz. Her deneme kaydedilir. |
| Mobil QR okutma | `qr_okutma_degerlendir()`; tek kullanımlık, 30 sn geçerli. |
| Challenge QR | "Ekranda QR göster" → merkez okuyucuya bağlı challenge üretir; mobil uygulama okutup yanıtlar; izin çıkarsa merkez kapı komutu üretir, denetleyici komutu çekip kapıyı açar. |
| Plaka (ANPR yolu) | `plaka_okuma_degerlendir()`, kaynak `otomatik`, güven skoru saklanır. Bariyerin yönü sabittir. |
| Terminal komutu | Denetleyici 1 sn'de bir `komutlar` çeker, kapıyı açar, `komut_tamam` bildirir. |
| Sinyal | 5 sn'de bir. Web panelinde 30 sn'den eski sinyal "Sinyal yok" olarak gösterilir (çevrimdışı denetleyici kendini bildiremez). |
| **Bağlantı kesik** | Otomatik kart/QR/plaka doğrulaması **durur**; istek "DOĞRULANAMADI" olarak reddedilir, kapı **açılmaz**. Çıkış için fiziksel acil çıkış ve kulübe manuel kontrolü kullanılır. Doğrulanamayan denemeler merkeze aktarılmaz (karar merkezde verilmediği için). |
| **Fiziksel manuel düğme** | Kapı buluttan bağımsız açılır. Olay benzersiz `olay_kimligi` ve gerçek `olay_zamani` ile kuyruğa yazılır; bağlantı varsa hemen, yoksa bağlantı gelince aktarılır. Ziyaretçi girişi işaretlendiyse ad, soyad, geliş nedeni ve en az 3 karakterlik detay **bağlantı kesikken de** zorunludur. Tek yönlü bariyer fiziksel düğmede de ters yönde kullanılamaz. |
| Bağlantı geri gelince | Kuyruk otomatik aktarılır (`cevrimdisi_aktar`). Sunucu idempotenttir: aynı olay tekrar gelirse yeni kayıt oluşmaz, mevcut kayıt ezilmez. Sunucunun kalıcı olarak reddettiği olay kuyruktan çıkar ve hata loglanır. |
| Acil çıkış | Yazılımdan tamamen bağımsızdır; simülatörde düğmesi yoktur. |

**Önemli sınır:** Kablolama, elektrik ve kapı kartının yerel manuel çalışması bu yazılımın kapsamı dışındadır. Gerçek donanım yerel kayıt tutamıyorsa (`supportsLocalLog = false`) fiziksel düğmeyle yapılan açmalar merkeze ulaşmaz; denetleyici bunu uyarı olarak loglar.

## 4. Kurulum ve çalıştırma

### Yerel (önerilen)
```powershell
npx supabase start
```
```powershell
cd simulator
npm install
npm run kurulum:yerel
npm start
```
Arayüz: http://127.0.0.1:5180

`kurulum:yerel` yalnızca yerel yığında çalışır; iki denetleyici için yeni anahtar üretir (eski anahtarlar geçersizleşir) ve `simulator/.env` dosyasını yazar. Anahtarlar ekrana yazdırılmaz ve `.env` commit edilmez.

### Bulut demo projesine bağlamak
**Betikle (önerilen):** Supabase CLI girişi ve `supabase link` yapılmış olmalı.
1. `npm run kurulum:bulut -- --onay` → bağlı projede iki denetleyicinin anahtarını yeniler (eskiler geçersiz olur) ve `simulator/.env.bulut` yazar. Anahtarlar ekrana basılmaz; service_role anahtarı kullanılmaz.
2. `npm run start:bulut` → http://127.0.0.1:5181 (yerel simülatörden ayrı port ve ayrı çevrimdışı kuyruk `.veri-bulut`; yerel kuyruktaki olaylar buluta gitmez).

**Elle:** Yönetici panelinde *Terminaller → Kapı denetleyicileri → Yeni anahtar üret* (anahtar yalnızca bir kez gösterilir) → değerleri `simulator/.env.bulut` dosyasına yazın (`SIMULATOR_FUNCTIONS_URL=https://<proje-ref>.supabase.co/functions/v1`, iki anahtar, `SIMULATOR_PORT=5181`) → `npm run start:bulut`.

Simülatör yalnızca `127.0.0.1` adresine bağlanır ve internete yayınlanmamalıdır (anahtarları tutar).

### Güvenlik panelinden başlatma (DEMO)
Güvenlik panelinin üstündeki **Demo · Kapı simülatörü** kartı, simülatörün bu bilgisayarda çalışıp çalışmadığını gösterir; çalışıyorsa **Simülatörü aç**, çalışmıyorsa **Simülatörü başlat** düğmesi çıkar.

Web sayfası bilgisayarda program başlatamaz. Bu yüzden düğme, bilgisayarda **bir kez** tanımlanan `kampus-simulator://` bağlantısını açar; tarayıcı onay ister, Windows `scripts/simulator-baslat.ps1` betiğini çalıştırır. Betik bulut simülatörünü küçültülmüş bir konsol penceresinde başlatır (pencereyi kapatmak simülatörü durdurur) ve `http://127.0.0.1:5181` sayfasını açar.

Kurulum (kulübe/demo bilgisayarında, depo klasöründe; yalnızca geçerli Windows kullanıcısı için, yönetici izni gerekmez):
```powershell
npm --prefix simulator install
```
```powershell
npm --prefix simulator run kurulum:bulut -- --onay
```
```powershell
npm --prefix simulator run protokol:kur
```
Kaldırma: `npm --prefix simulator run protokol:kaldir`. Depo klasörü taşınırsa `protokol:kur` yeniden çalıştırılır.

Güvenlik notları:
- Bağlantının içeriği betiğe **verilmez**; başka bir site bu bağlantıyı tetiklese bile yalnızca simülatör başlar (tarayıcı yine onay ister).
- Panel yalnızca `GET /api/saglik` uç noktasını okuyabilir (CORS yalnızca `https://kampus-guvenlik-demo.vercel.app` ve yerel geliştirme adresleri; liste `SIMULATOR_PANEL_KOKENLERI` ile değiştirilebilir). Yanıtta anahtar, log veya kişi bilgisi yoktur.
- Simülatörün diğer tüm uç noktaları başka sitelerden gelen istekleri reddeder (Origin kontrolü → 403), yalnızca `application/json` kabul eder (form ile sahte istek → 415) ve yalnızca yerel `Host` başlığını kabul eder (DNS rebinding → 421).
- Chrome, herkese açık bir sitenin yerel adrese erişimi için bir kez "yerel ağdaki cihazlara erişim" izni sorabilir; izin verilmezse kart "çalışmıyor" gösterir ama düğmeler yine çalışır.
- Gerçek donanım kurulduğunda `apps/web/src/pages/guard/SimulatorLauncher.tsx`, `GuardDashboard`'daki tek satır ve CSP'deki `http://127.0.0.1:5181` kaldırılır.

## 5. Arayüzde gösterilebilecek senaryolar

| Senaryo | Nasıl |
|---|---|
| Başarılı / başarısız kart | K-T1 dış okuyucu: `B0000004` (izin), `B0000005` (kayıp kart), `FFFF0001` (bilinmeyen) |
| Şüpheli geçiş uyarısı | Aynı tanınmayan kartı 20 sn içinde 3 kez okutun → güvenlik panelinde (iki terminalde) uyarı |
| Kapalı saat / serbest çıkış | 22:00–07:00 arasında dış okuyucu ret, iç okuyucu izin |
| Terminalden manuel açma | Güvenlik panelinde "Manuel aç" → simülatörde kapı "terminal komutu" ile açılır |
| Araç | K-B1: `35ABC123` izin, `35DEF456` izin yok |
| Bağlantı kesintisi | "Bağlantıyı kes" → kart okutma "DOĞRULANAMADI"; "Fiziksel düğmeye bas" → kapı açılır, olay kuyrukta; "Bağlantıyı geri getir" → otomatik aktarım; güvenlik panelinde "Fiziksel manuel / Çevrimdışı aktarım" olarak görünür |
| QR (Akış 2) | "Ekranda QR göster" → mobil uygulama ile okutma (Aşama 4) |

## 6. Testler

`npm run senaryolar` — simülatör denetleyicisini gerçek yerel Supabase yığınına bağlayarak 32 senaryoyu otomatik doğrular (kart, şüpheli geçiş, plaka, terminal komutu, iki yönlü QR, bağlantı kesintisi, fiziksel düğme, çevrimdışı aktarım, idempotent tekrar aktarım). Sonuçlar: [test-plani.md](test-plani.md).
