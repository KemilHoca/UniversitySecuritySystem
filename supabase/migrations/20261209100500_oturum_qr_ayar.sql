-- =====================================================================
-- 06 · Panel oturumları, kapı komutları, çalışma saatleri, QR ayarları
--      ve kısa ömürlü QR / challenge kayıtları
-- =====================================================================

-- Web paneli oturumları (güvenlik ve yönetici). Supabase Auth oturum
-- kimliğine (JWT 'session_id') bağlanır. 5 dk hareketsizlik veritabanında
-- son_etkinlik üzerinden değerlendirilir; süresi dolan oturum yeniden
-- açılamaz — kullanıcı yeniden giriş yapmalıdır.
create table public.panel_oturumlari (
  auth_oturum_id uuid primary key,
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  terminal_cihaz_id uuid references public.terminal_cihazlari (terminal_cihaz_id) on delete restrict,
  baslangic_zamani timestamptz not null default now(),
  son_etkinlik timestamptz not null default now(),
  kapanis_zamani timestamptz,
  kapanis_nedeni text check (kapanis_nedeni in ('cikis', 'hareketsizlik', 'pasif_kullanici', 'cihaz_iptal', 'yeni_oturum'))
);
create index panel_oturumlari_kullanici_idx on public.panel_oturumlari (kullanici_id) where kapanis_zamani is null;

-- Güvenlik terminalinden verilen kapı açma komutları. Denetleyici (simülatör)
-- cihaz geçidi üzerinden komutları çeker ve sonucunu bildirir.
create table public.kapi_komutlari (
  komut_id uuid primary key default gen_random_uuid(),
  erisim_kaydi_id uuid not null unique references public.erisim_kayitlari (erisim_kaydi_id) on delete restrict,
  turnike_id uuid references public.turnikeler (turnike_id) on delete restrict,
  bariyer_id uuid references public.arac_bariyerleri (bariyer_id) on delete restrict,
  yon public.gecis_yonu not null,
  durum public.kapi_komut_durumu not null default 'bekliyor',
  olusturma_zamani timestamptz not null default now(),
  iletilme_zamani timestamptz,
  tamamlanma_zamani timestamptz,
  constraint kapi_komutlari_tek_kapi_ck check (num_nonnulls(turnike_id, bariyer_id) = 1)
);
create index kapi_komutlari_bekleyen_idx on public.kapi_komutlari (olusturma_zamani) where durum = 'bekliyor';

-- Çalışma saatleri (ISO gün: 1 = Pazartesi ... 7 = Pazar). Sabit kod yok.
create table public.calisma_saatleri (
  gun smallint primary key check (gun between 1 and 7),
  acilis_saati time not null,
  kapanis_saati time not null,
  acik boolean not null default true,
  guncelleyen_kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  guncelleme_tarihi timestamptz not null default now(),
  constraint calisma_saatleri_aralik_ck check (kapanis_saati > acilis_saati)
);
create trigger calisma_saatleri_guncelleme_tg
before update on public.calisma_saatleri
for each row execute function public.guncelleme_tarihini_ayarla();

-- QR kullanımına izin verilen kullanıcı türleri.
create table public.qr_rol_ayarlari (
  kullanici_turu public.kullanici_turu primary key,
  qr_aktif boolean not null default false,
  guncelleyen_kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  guncelleme_tarihi timestamptz not null default now()
);
create trigger qr_rol_ayarlari_guncelleme_tg
before update on public.qr_rol_ayarlari
for each row execute function public.guncelleme_tarihini_ayarla();

-- Akış 1: mobil uygulamanın gösterdiği dinamik QR. QR içinde yalnızca rastgele,
-- anlamsız bir belirteç vardır; veritabanında sadece sha256 özeti tutulur.
create table public.qr_kodlari (
  qr_kodu_id uuid primary key default gen_random_uuid(),
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  belirtec_ozeti text not null unique,
  olusturma_zamani timestamptz not null default now(),
  son_gecerlilik timestamptz not null,
  kullanim_zamani timestamptz,
  kullanan_okuyucu_id uuid references public.kart_okuyuculari (okuyucu_id) on delete restrict,
  constraint qr_kodlari_sure_ck check (son_gecerlilik > olusturma_zamani),
  constraint qr_kodlari_kullanim_ck check ((kullanim_zamani is null) = (kullanan_okuyucu_id is null))
);
create index qr_kodlari_kullanici_idx on public.qr_kodlari (kullanici_id, olusturma_zamani desc);

-- Akış 2: okuyucunun (cihazın) gösterdiği challenge QR. Mobil uygulama tarar,
-- oturum açmış kullanıcı olarak yanıtlar; sunucu tek kullanımlık doğrular.
create table public.qr_challengeleri (
  challenge_id uuid primary key default gen_random_uuid(),
  okuyucu_id uuid not null references public.kart_okuyuculari (okuyucu_id) on delete restrict,
  nonce_ozeti text not null unique,
  olusturma_zamani timestamptz not null default now(),
  son_gecerlilik timestamptz not null,
  kullanim_zamani timestamptz,
  kullanan_kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  constraint qr_challengeleri_sure_ck check (son_gecerlilik > olusturma_zamani),
  constraint qr_challengeleri_kullanim_ck check ((kullanim_zamani is null) = (kullanan_kullanici_id is null))
);
create index qr_challengeleri_okuyucu_idx on public.qr_challengeleri (okuyucu_id, olusturma_zamani desc);

-- Başlangıç ayarları (envanter dışı yapılandırma; demo sıfırlamada da geri yüklenir)
insert into public.calisma_saatleri (gun, acilis_saati, kapanis_saati, acik)
select g, time '07:00', time '22:00', true from generate_series(1, 7) g;

insert into public.qr_rol_ayarlari (kullanici_turu, qr_aktif) values
  ('ogrenci', true), ('personel', true), ('guvenlik', false), ('yonetici', false);
