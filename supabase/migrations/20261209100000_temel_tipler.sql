-- =====================================================================
-- 01 · Temel tipler, eklentiler ve sistem ayarları
-- Tüm tablo / sütun / enum isimleri Türkçe (ASCII) ve snake_case'tir.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Enum tipleri
-- ---------------------------------------------------------------------
create type public.kullanici_turu as enum ('ogrenci', 'personel', 'guvenlik', 'yonetici');
create type public.personel_turu as enum ('akademik', 'idari', 'hizmet');
create type public.kampus_girisi as enum ('kuzey', 'guney');
create type public.gecis_yonu as enum ('giris', 'cikis');
create type public.okuyucu_tarafi as enum ('dis', 'ic');
create type public.bariyer_islevi as enum ('giris', 'cikis', 'cift_yonlu', 'bilinmiyor');
create type public.baglanti_durumu as enum ('cevrimici', 'cevrimdisi', 'bilinmiyor');
create type public.kart_durumu as enum ('aktif', 'kayip', 'hasarli', 'degistirildi', 'iptal');
create type public.gecis_turu as enum ('yaya', 'arac');
create type public.erisim_sonucu as enum ('izin', 'ret');
-- kart: kalıcı RFID/NFC kart · ziyaretci_karti: geçici ziyaretçi kartı
-- qr: mobil QR (iki yön) · plaka: plaka okuma (manuel/otomatik)
-- manuel: güvenlik terminalinden yazılım üzerinden açma
-- fiziksel_manuel: bağlantıdan bağımsız, kulübedeki yerel/kablolu düğme (sonradan aktarılır)
create type public.erisim_kaynagi as enum ('kart', 'ziyaretci_karti', 'qr', 'plaka', 'manuel', 'fiziksel_manuel');
create type public.ret_nedeni as enum (
  'bilinmeyen_kart',
  'pasif_kart',
  'pasif_kullanici',
  'kapali_saat',
  'arac_izni_yok',
  'bilinmeyen_plaka',
  'qr_gecersiz',
  'qr_suresi_doldu',
  'qr_tekrar_kullanim',
  'qr_rol_kapali',
  'ziyaret_bulunamadi',
  'nokta_pasif'
);
create type public.gelis_nedeni as enum ('ziyaret', 'gorevli_teknik', 'teslimat', 'diger');
create type public.plaka_kaynagi as enum ('manuel', 'otomatik');
create type public.kapi_komut_durumu as enum ('bekliyor', 'iletildi', 'tamamlandi', 'zaman_asimi');

-- ---------------------------------------------------------------------
-- Sistem ayarları (tek satır). Sabit kodlanmaması istenen eşikler burada.
-- ---------------------------------------------------------------------
create table public.sistem_ayarlari (
  ayar_id boolean primary key default true check (ayar_id),
  ortam_kodu text not null default 'DEMO' check (ortam_kodu in ('DEMO')),
  supabase_proje_ref text,
  saat_dilimi text not null default 'Europe/Istanbul',
  panel_hareketsizlik_dakika smallint not null default 5 check (panel_hareketsizlik_dakika between 1 and 60),
  supheli_deneme_esigi smallint not null default 3 check (supheli_deneme_esigi between 2 and 20),
  supheli_deneme_penceresi_saniye smallint not null default 20 check (supheli_deneme_penceresi_saniye between 5 and 600),
  qr_gecerlilik_saniye smallint not null default 30 check (qr_gecerlilik_saniye between 10 and 300),
  guncelleme_tarihi timestamptz not null default now()
);
comment on table public.sistem_ayarlari is 'Tek satırlık sistem ayarları. ortam_kodu yalnızca DEMO olabilir; demo sıfırlama bu satırı ve proje ref değerini doğrular.';

insert into public.sistem_ayarlari (ayar_id) values (true);

-- ---------------------------------------------------------------------
-- Demo veri dönemleri. Erişim kayıtları değiştirilemez olduğu için demo
-- sıfırlaması eski kayıtları silmez; yeni bir dönem açar. Arayüzler
-- varsayılan olarak yalnızca aktif dönemin kayıtlarını gösterir.
-- ---------------------------------------------------------------------
create table public.demo_donemleri (
  donem_id uuid primary key default gen_random_uuid(),
  donem_no integer not null unique check (donem_no > 0),
  baslangic_zamani timestamptz not null default now(),
  bitis_zamani timestamptz,
  constraint demo_donemleri_bitis_ck check (bitis_zamani is null or bitis_zamani >= baslangic_zamani)
);
create unique index demo_donemleri_tek_aktif_uk on public.demo_donemleri ((true)) where bitis_zamani is null;

insert into public.demo_donemleri (donem_no) values (1);

create or replace function public.aktif_donem_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select donem_id from public.demo_donemleri where bitis_zamani is null;
$$;

-- ---------------------------------------------------------------------
-- Ortak yardımcı: güncelleme_tarihi tetikleyicisi
-- ---------------------------------------------------------------------
create or replace function public.guncelleme_tarihini_ayarla()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.guncelleme_tarihi := now();
  return new;
end;
$$;

create trigger sistem_ayarlari_guncelleme_tg
before update on public.sistem_ayarlari
for each row execute function public.guncelleme_tarihini_ayarla();

-- Plaka normalizasyonu: büyük harf, boşluk/tire temizliği.
create or replace function public.plaka_normalize(p_plaka text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_plaka, ''), '[^0-9A-Za-z]', '', 'g'));
$$;
