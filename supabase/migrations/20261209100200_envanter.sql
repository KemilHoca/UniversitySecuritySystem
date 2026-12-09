-- =====================================================================
-- 03 · Fiziksel envanter: denetleyiciler, turnikeler, okuyucular,
--      araç bariyerleri, güvenlik terminalleri ve terminal kapı yetkileri
-- Envanter kalıcıdır; demo sıfırlaması bu tabloları silmez.
-- =====================================================================

-- Her kampüs girişinde kapıları yöneten donanım denetleyicisi (ör. ileride
-- Raspberry Pi / ESP32 ağ geçidi). İlk sürümde simülatör bu kimliği kullanır.
create table public.donanim_denetleyicileri (
  denetleyici_id uuid primary key default gen_random_uuid(),
  kod text not null unique check (kod ~ '^[A-Z0-9_]{3,40}$'),
  ad text not null,
  kampus_girisi public.kampus_girisi not null unique,
  anahtar_ozeti text, -- sha256(hex) — düz anahtar asla saklanmaz
  anahtar_olusturma_tarihi timestamptz,
  aktif boolean not null default true,
  son_sinyal_zamani timestamptz,
  olusturma_tarihi timestamptz not null default now()
);

create table public.turnikeler (
  turnike_id uuid primary key default gen_random_uuid(),
  kod text not null unique check (kod ~ '^[A-Z0-9-]{2,20}$'),
  kampus_girisi public.kampus_girisi not null,
  sira_no smallint not null check (sira_no between 1 and 20),
  aktif boolean not null default true,
  baglanti_durumu public.baglanti_durumu not null default 'bilinmiyor',
  son_sinyal_zamani timestamptz,
  son_acilma_zamani timestamptz,
  olusturma_tarihi timestamptz not null default now(),
  constraint turnikeler_giris_sira_uk unique (kampus_girisi, sira_no)
);

-- Her turnikede iki okuyucu: dış taraf = giriş, iç taraf = çıkış.
create table public.kart_okuyuculari (
  okuyucu_id uuid primary key default gen_random_uuid(),
  turnike_id uuid not null references public.turnikeler (turnike_id) on delete restrict,
  kod text not null unique check (kod ~ '^[A-Z0-9-]{2,24}$'),
  taraf public.okuyucu_tarafi not null,
  yon public.gecis_yonu not null,
  aktif boolean not null default true,
  olusturma_tarihi timestamptz not null default now(),
  constraint kart_okuyuculari_turnike_taraf_uk unique (turnike_id, taraf),
  constraint kart_okuyuculari_turnike_yon_uk unique (turnike_id, yon),
  constraint kart_okuyuculari_taraf_yon_ck check ((taraf = 'dis' and yon = 'giris') or (taraf = 'ic' and yon = 'cikis'))
);
create index kart_okuyuculari_turnike_idx on public.kart_okuyuculari (turnike_id);

create table public.arac_bariyerleri (
  bariyer_id uuid primary key default gen_random_uuid(),
  kod text not null unique check (kod ~ '^[A-Z0-9-]{2,20}$'),
  kampus_girisi public.kampus_girisi not null,
  sira_no smallint not null check (sira_no between 1 and 20),
  islev public.bariyer_islevi not null default 'bilinmiyor',
  aciklama text,
  aktif boolean not null default true,
  baglanti_durumu public.baglanti_durumu not null default 'bilinmiyor',
  son_sinyal_zamani timestamptz,
  son_acilma_zamani timestamptz,
  olusturma_tarihi timestamptz not null default now(),
  constraint arac_bariyerleri_giris_sira_uk unique (kampus_girisi, sira_no)
);

create table public.guvenlik_terminalleri (
  terminal_id uuid primary key default gen_random_uuid(),
  kod text not null unique check (kod ~ '^[A-Z0-9_]{3,40}$'),
  ad text not null,
  kampus_girisi public.kampus_girisi not null unique,
  aktif boolean not null default true,
  olusturma_tarihi timestamptz not null default now()
);

-- Terminalin manuel açabileceği kapılar. Her satır tam olarak bir turnike
-- veya bir bariyer gösterir.
create table public.terminal_kapi_yetkileri (
  terminal_kapi_yetkisi_id uuid primary key default gen_random_uuid(),
  terminal_id uuid not null references public.guvenlik_terminalleri (terminal_id) on delete restrict,
  turnike_id uuid references public.turnikeler (turnike_id) on delete restrict,
  bariyer_id uuid references public.arac_bariyerleri (bariyer_id) on delete restrict,
  olusturma_tarihi timestamptz not null default now(),
  constraint terminal_kapi_yetkileri_tek_kapi_ck check (num_nonnulls(turnike_id, bariyer_id) = 1)
);
create unique index terminal_kapi_yetkileri_turnike_uk on public.terminal_kapi_yetkileri (terminal_id, turnike_id) where turnike_id is not null;
create unique index terminal_kapi_yetkileri_bariyer_uk on public.terminal_kapi_yetkileri (terminal_id, bariyer_id) where bariyer_id is not null;
-- Bir kapı yalnızca bir terminale bağlı olabilir (Kuzey/Güney ayrımı).
create unique index terminal_kapi_yetkileri_turnike_tek_terminal_uk on public.terminal_kapi_yetkileri (turnike_id) where turnike_id is not null;
create unique index terminal_kapi_yetkileri_bariyer_tek_terminal_uk on public.terminal_kapi_yetkileri (bariyer_id) where bariyer_id is not null;

-- Yetki satırı yalnızca terminal ile aynı kampüs girişindeki kapıya verilebilir.
create or replace function public.terminal_kapi_yetkisi_kontrol()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_terminal_giris public.kampus_girisi;
  v_kapi_giris public.kampus_girisi;
begin
  select kampus_girisi into v_terminal_giris from public.guvenlik_terminalleri where terminal_id = new.terminal_id;
  if new.turnike_id is not null then
    select kampus_girisi into v_kapi_giris from public.turnikeler where turnike_id = new.turnike_id;
  else
    select kampus_girisi into v_kapi_giris from public.arac_bariyerleri where bariyer_id = new.bariyer_id;
  end if;
  if v_terminal_giris is distinct from v_kapi_giris then
    raise exception 'Terminal yalnızca kendi kampüs girişindeki kapılara yetkilendirilebilir.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger terminal_kapi_yetkileri_kontrol_tg
before insert or update on public.terminal_kapi_yetkileri
for each row execute function public.terminal_kapi_yetkisi_kontrol();

-- Terminal cihazı eşleştirmesi: yönetici tek kullanımlık eşleştirme kodu
-- üretir; kulübe bilgisayarındaki tarayıcı dışa aktarılamaz (non-extractable)
-- bir ECDSA P-256 anahtar çifti üretip açık anahtarını bu kodla kaydeder.
create table public.terminal_cihazlari (
  terminal_cihaz_id uuid primary key default gen_random_uuid(),
  terminal_id uuid not null references public.guvenlik_terminalleri (terminal_id) on delete restrict,
  cihaz_adi text not null check (length(btrim(cihaz_adi)) between 1 and 100),
  eslestirme_kodu_ozeti text unique,
  eslestirme_son_gecerlilik timestamptz,
  acik_anahtar_jwk jsonb,
  aktiflestirme_tarihi timestamptz,
  iptal_tarihi timestamptz,
  olusturan_yonetici_id uuid references public.yoneticiler (kullanici_id) on delete restrict,
  olusturma_tarihi timestamptz not null default now(),
  son_kullanim_tarihi timestamptz,
  constraint terminal_cihazlari_aktiflestirme_ck check (
    (aktiflestirme_tarihi is null and acik_anahtar_jwk is null)
    or (aktiflestirme_tarihi is not null and acik_anahtar_jwk is not null and eslestirme_kodu_ozeti is null)
  )
);
create index terminal_cihazlari_terminal_idx on public.terminal_cihazlari (terminal_id);
comment on column public.terminal_cihazlari.acik_anahtar_jwk is 'Tarayıcıda üretilen ECDSA P-256 açık anahtarı (JWK). Özel anahtar cihazdan çıkmaz; sunucu imzayı Edge Function içinde doğrular.';
