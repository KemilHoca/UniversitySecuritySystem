-- =====================================================================
-- 02 · Kullanıcılar ve rol alt tabloları
-- Tek rol kuralı:
--   * kullanicilar.kullanici_turu tek bir değer taşır (çoklu rol tablosu yok).
--   * Her alt tablo (kullanici_id, kullanici_turu) çiftiyle ana tabloya
--     bileşik FK verir ve kendi kullanici_turu sütunu CHECK ile sabittir.
--     Böylece bir kullanıcı yalnızca türüne uyan alt tabloda bulunabilir.
--   * Ertelenmiş (deferred) kısıt tetikleyicisi, işlem sonunda her
--     kullanıcının türüne uygun alt tablo satırının var olduğunu doğrular.
-- =====================================================================

create table public.kullanicilar (
  kullanici_id uuid primary key references auth.users (id) on delete restrict,
  eposta text not null,
  ad text not null check (length(btrim(ad)) between 1 and 100),
  soyad text not null check (length(btrim(soyad)) between 1 and 100),
  kullanici_turu public.kullanici_turu not null,
  aktif boolean not null default true,
  pasif_tarihi timestamptz,
  olusturma_tarihi timestamptz not null default now(),
  guncelleme_tarihi timestamptz not null default now(),
  constraint kullanicilar_eposta_bicim_ck check (eposta = lower(eposta) and eposta ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint kullanicilar_pasif_tarihi_ck check ((aktif and pasif_tarihi is null) or (not aktif and pasif_tarihi is not null)),
  -- Alt tabloların bileşik FK hedefi
  constraint kullanicilar_id_tur_uk unique (kullanici_id, kullanici_turu)
);
create unique index kullanicilar_eposta_uk on public.kullanicilar (eposta);
create index kullanicilar_tur_idx on public.kullanicilar (kullanici_turu);

comment on table public.kullanicilar is 'Tüm sistem kullanıcılarının ortak hesap bilgileri. kullanici_id = auth.users.id. Kayıtlar silinmez, pasife alınır.';

create trigger kullanicilar_guncelleme_tg
before update on public.kullanicilar
for each row execute function public.guncelleme_tarihini_ayarla();

-- Kullanıcı türü sonradan değiştirilemez (alt tablo tutarlılığı ve denetim için).
create or replace function public.kullanici_turu_degisimini_engelle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kullanici_turu is distinct from old.kullanici_turu then
    raise exception 'Kullanıcı türü değiştirilemez. Yeni bir hesap oluşturulmalıdır.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger kullanicilar_tur_sabit_tg
before update of kullanici_turu on public.kullanicilar
for each row execute function public.kullanici_turu_degisimini_engelle();

-- ---------------------------------------------------------------------
-- Rol alt tabloları
-- ---------------------------------------------------------------------
create table public.ogrenciler (
  kullanici_id uuid primary key,
  kullanici_turu public.kullanici_turu not null default 'ogrenci' check (kullanici_turu = 'ogrenci'),
  ogrenci_no text not null unique check (ogrenci_no ~ '^[0-9]{6,12}$'),
  fakulte text not null,
  bolum text not null,
  sinif smallint check (sinif between 1 and 7),
  constraint ogrenciler_kullanici_fk foreign key (kullanici_id, kullanici_turu)
    references public.kullanicilar (kullanici_id, kullanici_turu) on delete restrict
);

create table public.personeller (
  kullanici_id uuid primary key,
  kullanici_turu public.kullanici_turu not null default 'personel' check (kullanici_turu = 'personel'),
  personel_no text not null unique check (personel_no ~ '^[A-Z0-9-]{3,20}$'),
  personel_turu public.personel_turu not null,
  birim_adi text not null,
  unvan text,
  constraint personeller_kullanici_fk foreign key (kullanici_id, kullanici_turu)
    references public.kullanicilar (kullanici_id, kullanici_turu) on delete restrict
);

create table public.guvenlikler (
  kullanici_id uuid primary key,
  kullanici_turu public.kullanici_turu not null default 'guvenlik' check (kullanici_turu = 'guvenlik'),
  sicil_no text not null unique check (sicil_no ~ '^[A-Z0-9-]{3,20}$'),
  constraint guvenlikler_kullanici_fk foreign key (kullanici_id, kullanici_turu)
    references public.kullanicilar (kullanici_id, kullanici_turu) on delete restrict
);

create table public.yoneticiler (
  kullanici_id uuid primary key,
  kullanici_turu public.kullanici_turu not null default 'yonetici' check (kullanici_turu = 'yonetici'),
  sicil_no text not null unique check (sicil_no ~ '^[A-Z0-9-]{3,20}$'),
  unvan text,
  constraint yoneticiler_kullanici_fk foreign key (kullanici_id, kullanici_turu)
    references public.kullanicilar (kullanici_id, kullanici_turu) on delete restrict
);

-- ---------------------------------------------------------------------
-- İşlem sonunda (COMMIT anında) her kullanıcının tam olarak türüne uygun
-- bir alt tablo satırı olmalı. Alt tablo satırı silinirse de kontrol edilir.
-- ---------------------------------------------------------------------
create or replace function public.kullanici_alt_rol_kontrol()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_tur public.kullanici_turu;
  v_var boolean;
begin
  v_id := coalesce(new.kullanici_id, old.kullanici_id);
  if tg_op = 'DELETE' and tg_table_name = 'kullanicilar' then
    return null;
  end if;

  select kullanici_turu into v_tur from public.kullanicilar where kullanici_id = v_id;
  if v_tur is null then
    return null; -- ana satır yoksa FK zaten engeller
  end if;

  v_var := case v_tur
    when 'ogrenci'  then exists (select 1 from public.ogrenciler  where kullanici_id = v_id)
    when 'personel' then exists (select 1 from public.personeller where kullanici_id = v_id)
    when 'guvenlik' then exists (select 1 from public.guvenlikler where kullanici_id = v_id)
    when 'yonetici' then exists (select 1 from public.yoneticiler where kullanici_id = v_id)
  end;

  if not v_var then
    raise exception 'Kullanıcı % için "%" türüne ait alt tablo kaydı bulunmalıdır.', v_id, v_tur
      using errcode = 'integrity_constraint_violation';
  end if;
  return null;
end;
$$;

create constraint trigger kullanicilar_alt_rol_ctg
after insert on public.kullanicilar
deferrable initially deferred
for each row execute function public.kullanici_alt_rol_kontrol();

create constraint trigger ogrenciler_alt_rol_ctg
after delete on public.ogrenciler deferrable initially deferred
for each row execute function public.kullanici_alt_rol_kontrol();
create constraint trigger personeller_alt_rol_ctg
after delete on public.personeller deferrable initially deferred
for each row execute function public.kullanici_alt_rol_kontrol();
create constraint trigger guvenlikler_alt_rol_ctg
after delete on public.guvenlikler deferrable initially deferred
for each row execute function public.kullanici_alt_rol_kontrol();
create constraint trigger yoneticiler_alt_rol_ctg
after delete on public.yoneticiler deferrable initially deferred
for each row execute function public.kullanici_alt_rol_kontrol();
