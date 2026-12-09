-- =====================================================================
-- 05 · Ortak erişim kayıtları, plaka okuma kayıtları, denetim kayıtları
--      ve şüpheli geçiş uyarıları — append-only + hash zinciri
-- =====================================================================

create table public.erisim_kayitlari (
  erisim_kaydi_id uuid primary key default gen_random_uuid(),
  -- Kaynağın (cihaz/terminal) verdiği benzersiz olay kimliği: tekrar aktarımda idempotentlik.
  olay_kimligi uuid not null,
  sira_no bigint not null,
  donem_id uuid not null references public.demo_donemleri (donem_id) on delete restrict,
  olay_zamani timestamptz not null,                 -- olayın gerçek zamanı (UTC)
  kayit_zamani timestamptz not null default now(),  -- merkeze yazıldığı an
  gecis_turu public.gecis_turu not null,
  yon public.gecis_yonu not null,
  sonuc public.erisim_sonucu not null,
  ret_nedeni public.ret_nedeni,
  kaynak public.erisim_kaynagi not null,
  kampus_girisi public.kampus_girisi not null,
  -- Geçiş noktası
  turnike_id uuid references public.turnikeler (turnike_id) on delete restrict,
  okuyucu_id uuid references public.kart_okuyuculari (okuyucu_id) on delete restrict,
  bariyer_id uuid references public.arac_bariyerleri (bariyer_id) on delete restrict,
  -- Kimin geçtiği (biliniyorsa). Bilinmeyen kartta yalnızca kart_uid_snapshot dolar.
  kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  kart_id uuid references public.kartlar (kart_id) on delete restrict,
  ziyaretci_karti_id uuid references public.ziyaretci_kartlari (ziyaretci_karti_id) on delete restrict,
  ziyaret_id uuid references public.ziyaretler (ziyaret_id) on delete restrict,
  arac_id uuid references public.araclar (arac_id) on delete restrict,
  kart_uid_snapshot text,
  plaka_snapshot text,
  -- Manuel işlemler
  islem_yapan_guvenlik_id uuid references public.guvenlikler (kullanici_id) on delete restrict,
  terminal_id uuid references public.guvenlik_terminalleri (terminal_id) on delete restrict,
  manuel_neden public.gelis_nedeni,
  manuel_neden_detayi text,
  istisna boolean not null default false,  -- kapalı saat / farklı araç gibi istisnai izin
  cevrimdisi boolean not null default false, -- bağlantı kesintisinde oluşup sonradan aktarıldı
  -- Bütünlük
  onceki_ozet text not null,
  kayit_ozeti text not null,

  constraint erisim_kayitlari_olay_kimligi_uk unique (olay_kimligi),
  constraint erisim_kayitlari_sira_uk unique (sira_no),
  constraint erisim_kayitlari_ret_ck check ((sonuc = 'ret') = (ret_nedeni is not null)),
  constraint erisim_kayitlari_nokta_ck check (
    (gecis_turu = 'yaya' and turnike_id is not null and bariyer_id is null)
    or (gecis_turu = 'arac' and bariyer_id is not null and turnike_id is null and okuyucu_id is null)
  ),
  constraint erisim_kayitlari_manuel_ck check (
    kaynak not in ('manuel') or (islem_yapan_guvenlik_id is not null and terminal_id is not null)
  ),
  constraint erisim_kayitlari_ziyaretci_neden_ck check (
    ziyaret_id is null or kaynak not in ('manuel', 'fiziksel_manuel') or yon = 'cikis'
    or (manuel_neden is not null and length(btrim(coalesce(manuel_neden_detayi, ''))) >= 3)
  ),
  constraint erisim_kayitlari_kart_kaynak_ck check (kaynak <> 'kart' or kart_uid_snapshot is not null),
  constraint erisim_kayitlari_plaka_kaynak_ck check (kaynak <> 'plaka' or plaka_snapshot is not null)
);
create index erisim_kayitlari_olay_zamani_idx on public.erisim_kayitlari (olay_zamani desc);
create index erisim_kayitlari_kullanici_idx on public.erisim_kayitlari (kullanici_id, olay_zamani desc);
create index erisim_kayitlari_kart_uid_idx on public.erisim_kayitlari (kart_uid_snapshot, olay_zamani desc);
create index erisim_kayitlari_donem_idx on public.erisim_kayitlari (donem_id, olay_zamani desc);

comment on table public.erisim_kayitlari is 'Yaya, araç ve ziyaretçi geçişlerinin tek ortak, değiştirilemez (append-only) kaydı. Hash zinciriyle müdahale tespiti yapılır.';

-- Ham plaka okumaları (manuel giriş veya gelecekte ANPR/LPR).
create table public.plaka_okuma_kayitlari (
  plaka_okuma_id uuid primary key default gen_random_uuid(),
  erisim_kaydi_id uuid not null unique references public.erisim_kayitlari (erisim_kaydi_id) on delete restrict,
  bariyer_id uuid not null references public.arac_bariyerleri (bariyer_id) on delete restrict,
  okunan_plaka text not null,
  normalize_plaka text not null,
  kaynak public.plaka_kaynagi not null,
  guven_skoru numeric(5, 2) check (guven_skoru between 0 and 100),
  kaynak_cihaz text,
  okuma_zamani timestamptz not null,
  kayit_zamani timestamptz not null default now(),
  constraint plaka_okuma_guven_ck check (kaynak = 'otomatik' or guven_skoru is null)
);

-- Yönetim faaliyetleri (erişim kayıtlarından ayrı).
create table public.denetim_kayitlari (
  denetim_kaydi_id uuid primary key default gen_random_uuid(),
  sira_no bigint not null unique,
  islem_zamani timestamptz not null default now(),
  islem_yapan_kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict, -- null = sistem
  islem_turu text not null check (islem_turu ~ '^[a-z_]{3,60}$'),
  hedef_tablo text,
  hedef_kayit_id uuid,
  -- İşleme göre değişen ek bilgi (ör. dışa aktarılan tarih aralığı). Normalleştirilebilir
  -- ana veriler burada tutulmaz; yalnızca olay meta verisi.
  ayrintilar jsonb not null default '{}'::jsonb,
  onceki_ozet text not null,
  kayit_ozeti text not null
);
create index denetim_kayitlari_zaman_idx on public.denetim_kayitlari (islem_zamani desc);

-- Şüpheli geçiş uyarıları (3 ardışık başarısız deneme / 20 sn).
create table public.supheli_gecis_uyarilari (
  uyari_id uuid primary key default gen_random_uuid(),
  donem_id uuid not null references public.demo_donemleri (donem_id) on delete restrict,
  olusturma_zamani timestamptz not null default now(),
  tetikleyen_erisim_kaydi_id uuid not null unique references public.erisim_kayitlari (erisim_kaydi_id) on delete restrict,
  kullanici_id uuid references public.kullanicilar (kullanici_id) on delete restrict,
  kart_uid_snapshot text,
  deneme_sayisi smallint not null check (deneme_sayisi >= 2),
  constraint supheli_gecis_uyarilari_anahtar_ck check (kullanici_id is not null or kart_uid_snapshot is not null)
);
create index supheli_gecis_uyarilari_zaman_idx on public.supheli_gecis_uyarilari (olusturma_zamani desc);

-- ---------------------------------------------------------------------
-- Değiştirilemezlik: UPDATE / DELETE / TRUNCATE tetikleyiciyle engellenir.
-- (Ayrıca yetkiler de kaldırılır — bkz. RLS migration'ı.)
-- ---------------------------------------------------------------------
create or replace function public.degistirilemez_kayit_koru()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% tablosu değiştirilemez (append-only). % işlemine izin verilmez.', tg_table_name, tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['erisim_kayitlari', 'plaka_okuma_kayitlari', 'denetim_kayitlari', 'supheli_gecis_uyarilari'] loop
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.degistirilemez_kayit_koru()', t || '_degistirilemez_tg', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.degistirilemez_kayit_koru()', t || '_truncate_tg', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Hash zinciri. Her yeni satırın özeti = sha256(önceki özet || satır içeriği).
-- Sıra numarası, danışma kilidi (advisory lock) altında atanır; böylece eşzamanlı
-- eklemelerde zincir dallanmaz. Zaman damgaları UTC biçimlenir.
-- ---------------------------------------------------------------------
create or replace function public.kayit_ozeti_hesapla(p_onceki text, p_satir jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p_onceki || '|' || p_satir::text, 'sha256'), 'hex');
$$;

create or replace function public.erisim_kaydi_zincirle()
returns trigger
language plpgsql
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_onceki text;
  v_sira bigint;
begin
  perform pg_advisory_xact_lock(hashtext('erisim_kayitlari_zincir'));
  select kayit_ozeti, sira_no into v_onceki, v_sira from public.erisim_kayitlari order by sira_no desc limit 1;
  new.sira_no := coalesce(v_sira, 0) + 1;
  new.onceki_ozet := coalesce(v_onceki, repeat('0', 64));
  new.kayit_zamani := now();
  new.kayit_ozeti := '';
  new.kayit_ozeti := public.kayit_ozeti_hesapla(new.onceki_ozet, to_jsonb(new) - 'kayit_ozeti');
  return new;
end;
$$;

create trigger erisim_kayitlari_zincir_tg
before insert on public.erisim_kayitlari
for each row execute function public.erisim_kaydi_zincirle();

create or replace function public.denetim_kaydi_zincirle()
returns trigger
language plpgsql
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_onceki text;
  v_sira bigint;
begin
  perform pg_advisory_xact_lock(hashtext('denetim_kayitlari_zincir'));
  select kayit_ozeti, sira_no into v_onceki, v_sira from public.denetim_kayitlari order by sira_no desc limit 1;
  new.sira_no := coalesce(v_sira, 0) + 1;
  new.onceki_ozet := coalesce(v_onceki, repeat('0', 64));
  new.islem_zamani := now();
  new.kayit_ozeti := '';
  new.kayit_ozeti := public.kayit_ozeti_hesapla(new.onceki_ozet, to_jsonb(new) - 'kayit_ozeti');
  return new;
end;
$$;

create trigger denetim_kayitlari_zincir_tg
before insert on public.denetim_kayitlari
for each row execute function public.denetim_kaydi_zincirle();

-- Zincir doğrulama: bozuk ilk satırı döndürür (boş sonuç = zincir sağlam).
create or replace function public.kayit_zincirini_dogrula(p_tablo text)
returns table (sira_no bigint, beklenen_ozet text, kayitli_ozet text, sorun text)
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  r record;
  v_onceki text := repeat('0', 64);
  v_beklenen text;
begin
  if p_tablo not in ('erisim_kayitlari', 'denetim_kayitlari') then
    raise exception 'Geçersiz tablo: %', p_tablo;
  end if;
  for r in execute format('select t.sira_no, t.onceki_ozet, t.kayit_ozeti, to_jsonb(t) as satir from public.%I t order by t.sira_no', p_tablo) loop
    if r.onceki_ozet <> v_onceki then
      sira_no := r.sira_no; beklenen_ozet := v_onceki; kayitli_ozet := r.onceki_ozet; sorun := 'onceki_ozet zinciri kopuk';
      return next; return;
    end if;
    v_beklenen := public.kayit_ozeti_hesapla(r.onceki_ozet, jsonb_set(r.satir, '{kayit_ozeti}', '""') - 'kayit_ozeti');
    if v_beklenen <> r.kayit_ozeti then
      sira_no := r.sira_no; beklenen_ozet := v_beklenen; kayitli_ozet := r.kayit_ozeti; sorun := 'satır içeriği özetle uyuşmuyor';
      return next; return;
    end if;
    v_onceki := r.kayit_ozeti;
  end loop;
end;
$$;

-- Yardımcı: denetim kaydı ekleme (yalnızca security definer fonksiyonlardan çağrılır).
create or replace function public.denetim_kaydi_ekle(
  p_islem_turu text,
  p_hedef_tablo text default null,
  p_hedef_kayit_id uuid default null,
  p_ayrintilar jsonb default '{}'::jsonb,
  p_islem_yapan uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.denetim_kayitlari (islem_yapan_kullanici_id, islem_turu, hedef_tablo, hedef_kayit_id, ayrintilar, onceki_ozet, kayit_ozeti)
  values (coalesce(p_islem_yapan, auth.uid()), p_islem_turu, p_hedef_tablo, p_hedef_kayit_id, coalesce(p_ayrintilar, '{}'::jsonb), '', '')
  returning denetim_kaydi_id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Şüpheli geçiş değerlendirmesi (sunucu tarafında, her ret kaydında).
-- Anahtar: bilinen kullanıcıda kullanici_id, bilinmeyen kartta kart UID.
-- Pencere içindeki son N olay ret ise ve aynı anahtar için pencerede
-- daha önce uyarı yoksa uyarı üretilir ve iki terminale yayınlanır.
-- ---------------------------------------------------------------------
create or replace function public.supheli_gecis_degerlendir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_esik int;
  v_pencere interval;
  v_sayi int;
  v_ret_sayi int;
  v_uyari_id uuid;
  v_nokta text;
begin
  if new.sonuc <> 'ret' or (new.kullanici_id is null and new.kart_uid_snapshot is null) then
    return null;
  end if;

  select supheli_deneme_esigi, make_interval(secs => supheli_deneme_penceresi_saniye)
    into v_esik, v_pencere from public.sistem_ayarlari;

  select count(*), count(*) filter (where e.sonuc = 'ret')
    into v_sayi, v_ret_sayi
  from (
    select k.sonuc from public.erisim_kayitlari k
    where k.olay_zamani > new.olay_zamani - v_pencere
      and k.olay_zamani <= new.olay_zamani
      and (
        (new.kullanici_id is not null and k.kullanici_id = new.kullanici_id)
        or (new.kullanici_id is null and k.kullanici_id is null and k.kart_uid_snapshot = new.kart_uid_snapshot)
      )
    order by k.olay_zamani desc, k.sira_no desc
    limit v_esik
  ) e;

  if v_sayi < v_esik or v_ret_sayi < v_esik then
    return null;
  end if;

  -- Aynı anahtar için pencere içinde zaten uyarı üretildiyse tekrar üretme.
  if exists (
    select 1 from public.supheli_gecis_uyarilari u
    join public.erisim_kayitlari k on k.erisim_kaydi_id = u.tetikleyen_erisim_kaydi_id
    where k.olay_zamani > new.olay_zamani - v_pencere
      and ((new.kullanici_id is not null and u.kullanici_id = new.kullanici_id)
        or (new.kullanici_id is null and u.kullanici_id is null and u.kart_uid_snapshot = new.kart_uid_snapshot))
  ) then
    return null;
  end if;

  insert into public.supheli_gecis_uyarilari (donem_id, tetikleyen_erisim_kaydi_id, kullanici_id, kart_uid_snapshot, deneme_sayisi)
  values (new.donem_id, new.erisim_kaydi_id, new.kullanici_id, new.kart_uid_snapshot, v_esik)
  returning uyari_id into v_uyari_id;

  select coalesce(t.kod, b.kod) into v_nokta
  from (select 1) x
  left join public.turnikeler t on t.turnike_id = new.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = new.bariyer_id;

  -- Realtime Broadcast (özel kanal). Realtime yoksa (ör. bazı test ortamları)
  -- kayıt yine oluşur; istemciler tablo değişikliğini de dinleyebilir.
  begin
    perform realtime.send(
      jsonb_build_object(
        'uyari_id', v_uyari_id,
        'erisim_kaydi_id', new.erisim_kaydi_id,
        'kampus_girisi', new.kampus_girisi,
        'nokta_kodu', v_nokta,
        'gecis_turu', new.gecis_turu,
        'yon', new.yon,
        'olay_zamani', new.olay_zamani,
        'ret_nedeni', new.ret_nedeni,
        'kullanici_id', new.kullanici_id,
        'kart_uid', new.kart_uid_snapshot,
        'deneme_sayisi', v_esik
      ),
      'supheli_gecis',
      'guvenlik:uyarilar',
      true
    );
  exception when others then
    raise warning 'Realtime yayını yapılamadı: %', sqlerrm;
  end;
  return null;
end;
$$;

create trigger erisim_kayitlari_supheli_tg
after insert on public.erisim_kayitlari
for each row execute function public.supheli_gecis_degerlendir();
