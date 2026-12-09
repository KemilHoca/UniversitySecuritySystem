-- =====================================================================
-- 04 · Kartlar, araçlar, araç izinleri, ziyaretçiler ve ziyaretler
-- =====================================================================

-- Kalıcı kullanıcı kartları (RFID/NFC).
create table public.kartlar (
  kart_id uuid primary key default gen_random_uuid(),
  kart_uid text not null check (kart_uid ~ '^[0-9A-F]{8,20}$'),
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  durum public.kart_durumu not null default 'aktif',
  verilis_tarihi timestamptz not null default now(),
  pasif_tarihi timestamptz,
  pasif_aciklamasi text,
  constraint kartlar_kart_uid_uk unique (kart_uid),
  constraint kartlar_pasif_ck check ((durum = 'aktif' and pasif_tarihi is null) or (durum <> 'aktif' and pasif_tarihi is not null))
);
-- TEK AKTİF KART KURALI: kullanıcı başına en fazla bir 'aktif' kart.
create unique index kartlar_kullanici_tek_aktif_uk on public.kartlar (kullanici_id) where durum = 'aktif';
create index kartlar_kullanici_idx on public.kartlar (kullanici_id);

-- Pasif kart tekrar aktifleştirilemez (kayıp/iptal kart geri dönmez; yeni kart verilir).
create or replace function public.kart_durum_gecisi_kontrol()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Yalnızca demo sıfırlama işlemi (aynı transaction içinde) seed kartını geri getirebilir.
  if old.durum <> 'aktif' and new.durum = 'aktif' and coalesce(current_setting('uss.demo_sifirlama', true), '') <> 'on' then
    raise exception 'Pasife alınmış kart yeniden aktifleştirilemez; yeni kart atanmalıdır.' using errcode = 'check_violation';
  end if;
  if new.kart_uid <> old.kart_uid or new.kullanici_id <> old.kullanici_id then
    raise exception 'Kartın UID değeri veya sahibi değiştirilemez.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger kartlar_durum_gecisi_tg
before update on public.kartlar
for each row execute function public.kart_durum_gecisi_kontrol();

-- Ziyaretçilere verilen geçici kart havuzu (kişiye bağlı değil).
create table public.ziyaretci_kartlari (
  ziyaretci_karti_id uuid primary key default gen_random_uuid(),
  kart_uid text not null check (kart_uid ~ '^[0-9A-F]{8,20}$'),
  etiket text not null unique, -- kartın üzerindeki numara, ör. "ZK-K-01"
  kampus_girisi public.kampus_girisi not null,
  aktif boolean not null default true,
  olusturma_tarihi timestamptz not null default now(),
  constraint ziyaretci_kartlari_kart_uid_uk unique (kart_uid)
);

-- Kart UID'si kalıcı kartlar ile ziyaretçi kartları arasında da benzersiz olmalı.
create or replace function public.kart_uid_capraz_benzersizlik()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'kartlar' then
    if exists (select 1 from public.ziyaretci_kartlari where kart_uid = new.kart_uid) then
      raise exception 'Bu kart UID değeri bir ziyaretçi kartına ait.' using errcode = 'unique_violation';
    end if;
  else
    if exists (select 1 from public.kartlar where kart_uid = new.kart_uid) then
      raise exception 'Bu kart UID değeri bir kullanıcı kartına ait.' using errcode = 'unique_violation';
    end if;
  end if;
  return new;
end;
$$;
create trigger kartlar_uid_capraz_tg before insert or update of kart_uid on public.kartlar
for each row execute function public.kart_uid_capraz_benzersizlik();
create trigger ziyaretci_kartlari_uid_capraz_tg before insert or update of kart_uid on public.ziyaretci_kartlari
for each row execute function public.kart_uid_capraz_benzersizlik();

-- Kalıcı araç / plaka. TEK KALICI PLAKA KURALI: kullanici_id UNIQUE.
create table public.araclar (
  arac_id uuid primary key default gen_random_uuid(),
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  plaka text not null,
  marka_model text,
  renk text,
  olusturma_tarihi timestamptz not null default now(),
  guncelleme_tarihi timestamptz not null default now(),
  constraint araclar_kullanici_uk unique (kullanici_id),
  constraint araclar_plaka_uk unique (plaka),
  -- Türkiye plaka biçimi: 2 haneli il kodu + 1-3 harf + 2-4 rakam (normalize edilmiş)
  constraint araclar_plaka_bicim_ck check (plaka = public.plaka_normalize(plaka) and plaka ~ '^(0[1-9]|[1-7][0-9]|8[01])[A-Z]{1,3}[0-9]{2,4}$')
);

create trigger araclar_guncelleme_tg
before update on public.araclar
for each row execute function public.guncelleme_tarihini_ayarla();

-- Araç erişim izni: yöneticinin tanımladığı başlangıç–bitiş aralığı.
create table public.arac_izinleri (
  arac_izni_id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar (arac_id) on delete restrict,
  baslangic_zamani timestamptz not null,
  bitis_zamani timestamptz not null,
  iptal_zamani timestamptz,
  iptal_nedeni text,
  olusturan_yonetici_id uuid references public.yoneticiler (kullanici_id) on delete restrict,
  olusturma_tarihi timestamptz not null default now(),
  constraint arac_izinleri_aralik_ck check (bitis_zamani > baslangic_zamani),
  constraint arac_izinleri_iptal_ck check ((iptal_zamani is null and iptal_nedeni is null) or (iptal_zamani is not null and iptal_nedeni is not null)),
  -- Aynı araç için iptal edilmemiş izinler çakışamaz.
  constraint arac_izinleri_cakisma_ex exclude using gist (
    arac_id with =,
    tstzrange(baslangic_zamani, bitis_zamani, '[)') with &&
  ) where (iptal_zamani is null)
);
create index arac_izinleri_arac_idx on public.arac_izinleri (arac_id);

-- Ziyaretçi kişi kaydı (tekrar gelenler için yeniden kullanılır).
-- Veri minimizasyonu: telefon ve T.C. kimlik no isteğe bağlıdır ve
-- yalnızca yöneticiler tarafından görüntülenebilir.
create table public.ziyaretciler (
  ziyaretci_id uuid primary key default gen_random_uuid(),
  ad text not null check (length(btrim(ad)) between 1 and 100),
  soyad text not null check (length(btrim(soyad)) between 1 and 100),
  telefon text check (telefon ~ '^\+?[0-9 ]{10,16}$'),
  tc_kimlik_no text check (tc_kimlik_no ~ '^[1-9][0-9]{10}$'),
  kurum_adi text,
  tekrarlayan boolean not null default false,
  olusturan_kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  olusturma_tarihi timestamptz not null default now()
);
create index ziyaretciler_ad_soyad_idx on public.ziyaretciler (lower(soyad), lower(ad));

-- Her geliş ayrı bir ziyaret oturumudur.
create table public.ziyaretler (
  ziyaret_id uuid primary key default gen_random_uuid(),
  ziyaretci_id uuid not null references public.ziyaretciler (ziyaretci_id) on delete restrict,
  gelis_nedeni public.gelis_nedeni not null,
  neden_detayi text not null check (length(btrim(neden_detayi)) >= 3),
  ziyaret_edilen_kisi text,
  ziyaret_edilen_birim text,
  arac_plakasi text check (arac_plakasi is null or arac_plakasi = public.plaka_normalize(arac_plakasi)),
  ziyaretci_karti_id uuid references public.ziyaretci_kartlari (ziyaretci_karti_id) on delete restrict,
  giris_zamani timestamptz not null default now(),
  giris_terminal_id uuid references public.guvenlik_terminalleri (terminal_id) on delete restrict,
  giris_guvenlik_id uuid references public.guvenlikler (kullanici_id) on delete restrict,
  cikis_zamani timestamptz,
  cikis_terminal_id uuid references public.guvenlik_terminalleri (terminal_id) on delete restrict,
  cikis_guvenlik_id uuid references public.guvenlikler (kullanici_id) on delete restrict,
  cevrimdisi_kayit boolean not null default false,
  constraint ziyaretler_cikis_ck check (cikis_zamani is null or cikis_zamani >= giris_zamani),
  constraint ziyaretler_hedef_ck check (ziyaret_edilen_kisi is not null or ziyaret_edilen_birim is not null)
);
-- Bir ziyaretçinin aynı anda tek açık ziyareti; bir geçici kart aynı anda tek açık ziyarette.
create unique index ziyaretler_acik_ziyaretci_uk on public.ziyaretler (ziyaretci_id) where cikis_zamani is null;
create unique index ziyaretler_acik_kart_uk on public.ziyaretler (ziyaretci_karti_id) where cikis_zamani is null and ziyaretci_karti_id is not null;
create index ziyaretler_giris_zamani_idx on public.ziyaretler (giris_zamani desc);

-- Kayıp kart bildirimleri (mobil uygulamadan).
create table public.kayip_kart_bildirimleri (
  bildirim_id uuid primary key default gen_random_uuid(),
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  kart_id uuid not null references public.kartlar (kart_id) on delete restrict,
  aciklama text,
  bildirim_zamani timestamptz not null default now()
);
create index kayip_kart_bildirimleri_kullanici_idx on public.kayip_kart_bildirimleri (kullanici_id);
