-- =====================================================================
-- 14 · Kullanıcı yönetimi, toplu içe aktarma ve parola değişimi (Aşama 2)
-- Auth hesabının kendisi Edge Function'da Supabase Admin API ile açılır;
-- uygulama profili ve rol alt tablosu burada, tek transaction içinde yazılır.
-- =====================================================================

-- Rol alt tablosu alanlarını doğrulayıp yazan ortak iç fonksiyon.
create or replace function public.kullanici_alt_rol_yaz(p_kullanici_id uuid, p_tur public.kullanici_turu, p_ek jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_tur = 'ogrenci' then
    insert into public.ogrenciler (kullanici_id, ogrenci_no, fakulte, bolum, sinif)
    values (p_kullanici_id, btrim(p_ek ->> 'ogrenci_no'), btrim(p_ek ->> 'fakulte'), btrim(p_ek ->> 'bolum'), nullif(p_ek ->> 'sinif', '')::smallint)
    on conflict (kullanici_id) do update
      set ogrenci_no = excluded.ogrenci_no, fakulte = excluded.fakulte, bolum = excluded.bolum, sinif = excluded.sinif;
  elsif p_tur = 'personel' then
    insert into public.personeller (kullanici_id, personel_no, personel_turu, birim_adi, unvan)
    values (p_kullanici_id, upper(btrim(p_ek ->> 'personel_no')), (p_ek ->> 'personel_turu')::public.personel_turu,
            btrim(p_ek ->> 'birim_adi'), nullif(btrim(p_ek ->> 'unvan'), ''))
    on conflict (kullanici_id) do update
      set personel_no = excluded.personel_no, personel_turu = excluded.personel_turu, birim_adi = excluded.birim_adi, unvan = excluded.unvan;
  elsif p_tur = 'guvenlik' then
    insert into public.guvenlikler (kullanici_id, sicil_no) values (p_kullanici_id, upper(btrim(p_ek ->> 'sicil_no')))
    on conflict (kullanici_id) do update set sicil_no = excluded.sicil_no;
  else
    insert into public.yoneticiler (kullanici_id, sicil_no, unvan) values (p_kullanici_id, upper(btrim(p_ek ->> 'sicil_no')), nullif(btrim(p_ek ->> 'unvan'), ''))
    on conflict (kullanici_id) do update set sicil_no = excluded.sicil_no, unvan = excluded.unvan;
  end if;
end;
$$;

-- Edge Function (service_role): Auth hesabı oluşturulduktan sonra profili yazar.
create or replace function public.kullanici_olustur_sunucu(
  p_kullanici_id uuid,
  p_eposta text,
  p_ad text,
  p_soyad text,
  p_tur public.kullanici_turu,
  p_ek jsonb,
  p_islem_yapan uuid,
  p_kaynak text default 'tekil'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.kullanicilar (kullanici_id, eposta, ad, soyad, kullanici_turu)
  values (p_kullanici_id, lower(btrim(p_eposta)), btrim(p_ad), btrim(p_soyad), p_tur);
  perform public.kullanici_alt_rol_yaz(p_kullanici_id, p_tur, coalesce(p_ek, '{}'::jsonb));
  perform public.denetim_kaydi_ekle('kullanici_olusturuldu', 'kullanicilar', p_kullanici_id,
    jsonb_build_object('kullanici_turu', p_tur, 'eposta', lower(btrim(p_eposta)), 'kaynak', p_kaynak), p_islem_yapan);
  return p_kullanici_id;
end;
$$;

-- Yönetici: profil düzenleme (e-posta ve tür değişmez).
create or replace function public.kullanici_guncelle(p_kullanici_id uuid, p_ad text, p_soyad text, p_ek jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_tur public.kullanici_turu;
begin
  update public.kullanicilar set ad = btrim(p_ad), soyad = btrim(p_soyad) where kullanici_id = p_kullanici_id
  returning kullanici_turu into v_tur;
  if v_tur is null then
    raise exception 'Kullanıcı bulunamadı.' using errcode = '22023';
  end if;
  perform public.kullanici_alt_rol_yaz(p_kullanici_id, v_tur, coalesce(p_ek, '{}'::jsonb));
  perform public.denetim_kaydi_ekle('kullanici_guncellendi', 'kullanicilar', p_kullanici_id,
    jsonb_build_object('alanlar', (select jsonb_agg(k) from jsonb_object_keys(coalesce(p_ek, '{}'::jsonb)) k)));
end;
$$;

-- Edge Function (service_role): toplu içe aktarma özeti denetim kaydına.
create or replace function public.kullanici_ice_aktarma_denetle(p_islem_yapan uuid, p_ayrintilar jsonb)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select public.denetim_kaydi_ekle('kullanici_ice_aktarildi', 'kullanicilar', null, p_ayrintilar, p_islem_yapan);
$$;

-- Edge Function'ın yönetici kontrolünü kullanıcının kendi JWT'si ile yapabilmesi için.
-- (yonetici_mi zaten authenticated'a açık.)

-- ---------------------------------------------------------------------
-- Parola değişimi: mevcut parola veritabanında doğrulanır (bcrypt), başarısız
-- denemeler sayılır (15 dk içinde en fazla 5). Parola hiçbir tabloya/loga yazılmaz.
-- ---------------------------------------------------------------------
create table public.parola_denemeleri (
  deneme_id uuid primary key default gen_random_uuid(),
  kullanici_id uuid not null references public.kullanicilar (kullanici_id) on delete restrict,
  deneme_zamani timestamptz not null default now(),
  basarili boolean not null
);
create index parola_denemeleri_kullanici_idx on public.parola_denemeleri (kullanici_id, deneme_zamani desc);
alter table public.parola_denemeleri enable row level security;
revoke all on public.parola_denemeleri from anon, authenticated;

create or replace function public.mevcut_parolayi_dogrula_sunucu(p_kullanici_id uuid, p_parola text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ozet text;
  v_dogru boolean;
begin
  if (select count(*) from public.parola_denemeleri
      where kullanici_id = p_kullanici_id and not basarili and deneme_zamani > now() - interval '15 minutes') >= 5 then
    raise exception 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' using errcode = '54000';
  end if;
  select encrypted_password into v_ozet from auth.users where id = p_kullanici_id;
  v_dogru := v_ozet is not null and v_ozet <> '' and extensions.crypt(coalesce(p_parola, ''), v_ozet) = v_ozet;
  insert into public.parola_denemeleri (kullanici_id, basarili) values (p_kullanici_id, v_dogru);
  return v_dogru;
end;
$$;

create or replace function public.parola_degisimi_denetle(p_kullanici_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.denetim_kaydi_ekle('parola_degistirildi', 'kullanicilar', p_kullanici_id, '{}'::jsonb, p_kullanici_id);
$$;

-- Yetkiler
revoke execute on function
  public.kullanici_alt_rol_yaz(uuid, public.kullanici_turu, jsonb),
  public.kullanici_olustur_sunucu(uuid, text, text, text, public.kullanici_turu, jsonb, uuid, text),
  public.kullanici_ice_aktarma_denetle(uuid, jsonb),
  public.mevcut_parolayi_dogrula_sunucu(uuid, text),
  public.parola_degisimi_denetle(uuid),
  public.kullanici_guncelle(uuid, text, text, jsonb)
from public, anon, authenticated;
grant execute on function public.kullanici_guncelle(uuid, text, text, jsonb) to authenticated;
grant execute on function
  public.kullanici_alt_rol_yaz(uuid, public.kullanici_turu, jsonb),
  public.kullanici_olustur_sunucu(uuid, text, text, text, public.kullanici_turu, jsonb, uuid, text),
  public.kullanici_ice_aktarma_denetle(uuid, jsonb),
  public.mevcut_parolayi_dogrula_sunucu(uuid, text),
  public.parola_degisimi_denetle(uuid),
  public.kullanici_guncelle(uuid, text, text, jsonb)
to service_role;

-- Demo sıfırlama: parola denemeleri de temizlenir (operasyonel tablo).
-- (demo_verilerini_yukle bu tabloyu bilmez; ayrı tetiklemek yerine sıfırlama
-- RPC'si üzerinden temizlenir.)
create or replace function public.demo_verilerini_sifirla(p_proje_ref text, p_onay_metni text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_ayar public.sistem_ayarlari;
begin
  select * into v_ayar from public.sistem_ayarlari;
  if v_ayar.ortam_kodu <> 'DEMO' then
    raise exception 'Bu ortam demo ortamı değil; sıfırlama yapılamaz.' using errcode = '42501';
  end if;
  if v_ayar.supabase_proje_ref is null or v_ayar.supabase_proje_ref <> coalesce(p_proje_ref, '') then
    raise exception 'Proje doğrulaması başarısız: istemcinin bağlı olduğu proje (%) veritabanında kayıtlı demo projesiyle eşleşmiyor.', p_proje_ref
      using errcode = '42501';
  end if;
  if p_onay_metni is distinct from 'DEMO VERILERINI SIFIRLA' then
    raise exception 'Onay metni hatalı.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('demo_sifirlama'));
  delete from public.parola_denemeleri;
  return public.demo_verilerini_yukle(true, v_admin);
end;
$$;
revoke execute on function public.demo_verilerini_sifirla(text, text) from public, anon;
grant execute on function public.demo_verilerini_sifirla(text, text) to authenticated, service_role;
