-- =====================================================================
-- 08 · Yetki yardımcıları ve panel oturumu yönetimi
-- Yetki kararları React'te değil, burada (ve Edge Function'larda) verilir.
-- =====================================================================

create or replace function public.jwt_oturum_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid;
$$;

-- Oturum açmış ve aktif kullanıcının türü (pasif kullanıcı için null).
create or replace function public.mevcut_kullanici_turu()
returns public.kullanici_turu
language sql
stable
security definer
set search_path = ''
as $$
  select k.kullanici_turu from public.kullanicilar k where k.kullanici_id = auth.uid() and k.aktif;
$$;

-- Panel oturumu: JWT'deki Auth oturumu hâlâ var, panel oturumu açık ve
-- son etkinlik hareketsizlik sınırı içinde.
create or replace function public.panel_oturumu_gecerli()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.panel_oturumlari p
    join auth.sessions s on s.id = p.auth_oturum_id and s.user_id = p.kullanici_id
    cross join public.sistem_ayarlari a
    where p.auth_oturum_id = public.jwt_oturum_id()
      and p.kullanici_id = auth.uid()
      and p.kapanis_zamani is null
      and p.son_etkinlik > now() - make_interval(mins => a.panel_hareketsizlik_dakika)
  );
$$;

-- Yönetici: aktif yönetici + MFA (aal2) + geçerli panel oturumu.
create or replace function public.yonetici_mi()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.mevcut_kullanici_turu() = 'yonetici'
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and public.panel_oturumu_gecerli();
$$;

-- Güvenlik görevlisinin, eşleştirilmiş terminal cihazından açtığı geçerli
-- panel oturumunun terminali. Kişisel cihazdan giriş yapan görevlinin
-- terminal oturumu olmadığı için null döner.
create or replace function public.aktif_terminal_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select g.terminal_id
  from public.panel_oturumlari p
  join public.terminal_cihazlari c on c.terminal_cihaz_id = p.terminal_cihaz_id
  join public.guvenlik_terminalleri g on g.terminal_id = c.terminal_id
  where public.mevcut_kullanici_turu() = 'guvenlik'
    and public.panel_oturumu_gecerli()
    and p.auth_oturum_id = public.jwt_oturum_id()
    and c.aktiflestirme_tarihi is not null
    and c.iptal_tarihi is null
    and g.aktif;
$$;

create or replace function public.guvenlik_mi()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.aktif_terminal_id() is not null;
$$;

create or replace function public.yonetici_veya_guvenlik_mi()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.yonetici_mi() or public.guvenlik_mi();
$$;

-- Yetki hatası yardımcıları
create or replace function public.yonetici_gerekli()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.yonetici_mi() then
    raise exception 'Bu işlem için MFA doğrulamalı, süresi dolmamış bir yönetici oturumu gerekir.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

create or replace function public.guvenlik_terminali_gerekli()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_terminal uuid := public.aktif_terminal_id();
begin
  if v_terminal is null then
    raise exception 'Bu işlem yalnızca eşleştirilmiş güvenlik terminalinden, geçerli bir güvenlik görevlisi oturumuyla yapılabilir.' using errcode = '42501';
  end if;
  return v_terminal;
end;
$$;

-- Terminal belirtilen kapıyı manuel açabilir mi?
create or replace function public.terminal_kapiya_yetkili_mi(p_terminal_id uuid, p_turnike_id uuid, p_bariyer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.terminal_kapi_yetkileri y
    where y.terminal_id = p_terminal_id
      and ((p_turnike_id is not null and y.turnike_id = p_turnike_id)
        or (p_bariyer_id is not null and y.bariyer_id = p_bariyer_id))
  );
$$;

-- Çalışma saatleri (Europe/Istanbul yerel saatine göre)
create or replace function public.calisma_saati_acik_mi(p_zaman timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.calisma_saatleri c
    cross join public.sistem_ayarlari a
    where c.gun = extract(isodow from (p_zaman at time zone a.saat_dilimi))::smallint
      and c.acik
      and (p_zaman at time zone a.saat_dilimi)::time >= c.acilis_saati
      and (p_zaman at time zone a.saat_dilimi)::time < c.kapanis_saati
  );
$$;

-- Bugünün (İstanbul) başlangıç anı (UTC timestamptz olarak)
create or replace function public.bugun_baslangic()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select (date_trunc('day', now() at time zone a.saat_dilimi)) at time zone a.saat_dilimi
  from public.sistem_ayarlari a;
$$;

-- ---------------------------------------------------------------------
-- Panel oturumu yaşam döngüsü
-- ---------------------------------------------------------------------

-- Edge Function (service_role) tarafından çağrılır: güvenlik görevlisi için
-- terminal imzası, yönetici için aal2 doğrulandıktan sonra.
create or replace function public.panel_oturumu_baslat_sunucu(
  p_kullanici_id uuid,
  p_auth_oturum_id uuid,
  p_terminal_cihaz_id uuid default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tur public.kullanici_turu;
  v_oturum record;
  v_mevcut public.panel_oturumlari;
begin
  select kullanici_turu into v_tur from public.kullanicilar where kullanici_id = p_kullanici_id and aktif;
  if v_tur is null or v_tur not in ('guvenlik', 'yonetici') then
    raise exception 'Panel oturumu yalnızca aktif güvenlik görevlisi veya yönetici için açılabilir.' using errcode = '42501';
  end if;

  select id, user_id, created_at, aal::text as aal into v_oturum from auth.sessions where id = p_auth_oturum_id;
  if v_oturum.id is null or v_oturum.user_id <> p_kullanici_id then
    raise exception 'Geçersiz kimlik doğrulama oturumu.' using errcode = '42501';
  end if;

  select * into v_mevcut from public.panel_oturumlari where auth_oturum_id = p_auth_oturum_id;
  if found then
    if v_mevcut.kapanis_zamani is null and v_mevcut.terminal_cihaz_id is not distinct from p_terminal_cihaz_id
       and v_mevcut.son_etkinlik > now() - make_interval(mins => (select panel_hareketsizlik_dakika from public.sistem_ayarlari)) then
      update public.panel_oturumlari set son_etkinlik = now() where auth_oturum_id = p_auth_oturum_id;
      return now();
    end if;
    raise exception 'Bu oturumun süresi dolmuş veya kapatılmış. Lütfen yeniden giriş yapın.' using errcode = '42501';
  end if;

  -- Panel oturumu yalnızca yeni açılmış bir Auth oturumundan başlatılabilir.
  if v_oturum.created_at < now() - interval '10 minutes' then
    raise exception 'Panel oturumu için yeniden giriş yapılması gerekir.' using errcode = '42501';
  end if;

  if v_tur = 'guvenlik' then
    if p_terminal_cihaz_id is null or not exists (
      select 1 from public.terminal_cihazlari c join public.guvenlik_terminalleri g using (terminal_id)
      where c.terminal_cihaz_id = p_terminal_cihaz_id and c.aktiflestirme_tarihi is not null and c.iptal_tarihi is null and g.aktif
    ) then
      raise exception 'Güvenlik paneli yalnızca eşleştirilmiş güvenlik terminalinden açılabilir.' using errcode = '42501';
    end if;
    update public.terminal_cihazlari set son_kullanim_tarihi = now() where terminal_cihaz_id = p_terminal_cihaz_id;
  else
    if p_terminal_cihaz_id is not null then
      raise exception 'Yönetici oturumu terminal cihazına bağlanamaz.' using errcode = '42501';
    end if;
    if v_oturum.aal <> 'aal2' then
      raise exception 'Yönetici paneli için MFA doğrulaması zorunludur.' using errcode = '42501';
    end if;
  end if;

  insert into public.panel_oturumlari (auth_oturum_id, kullanici_id, terminal_cihaz_id)
  values (p_auth_oturum_id, p_kullanici_id, p_terminal_cihaz_id);

  perform public.denetim_kaydi_ekle('panel_oturumu_acildi', 'panel_oturumlari', p_auth_oturum_id,
    jsonb_build_object('terminal_cihaz_id', p_terminal_cihaz_id, 'kullanici_turu', v_tur), p_kullanici_id);
  return now();
end;
$$;

-- İstemci, kullanıcı etkinliği oldukça (en fazla ~30 sn'de bir) çağırır.
-- Süresi dolmuşsa panel oturumunu kapatır ve Auth oturumunu siler (yenileme
-- belirteci de geçersiz olur). Dönen false → istemci çıkış yapmalı.
create or replace function public.panel_etkinligi_bildir()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_oturum uuid := public.jwt_oturum_id();
begin
  if public.panel_oturumu_gecerli() then
    update public.panel_oturumlari set son_etkinlik = now() where auth_oturum_id = v_oturum;
    return true;
  end if;
  update public.panel_oturumlari
     set kapanis_zamani = now(), kapanis_nedeni = 'hareketsizlik'
   where auth_oturum_id = v_oturum and kullanici_id = auth.uid() and kapanis_zamani is null;
  delete from auth.sessions where id = v_oturum and user_id = auth.uid();
  return false;
end;
$$;

create or replace function public.panel_oturumunu_kapat()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.panel_oturumlari
     set kapanis_zamani = now(), kapanis_nedeni = 'cikis'
   where auth_oturum_id = public.jwt_oturum_id() and kullanici_id = auth.uid() and kapanis_zamani is null;
end;
$$;

-- Oturum açan kullanıcının panel durumu (istemci yönlendirmesi için; yetki
-- kararı değildir, yalnızca bilgi).
create or replace function public.oturum_bilgim()
returns table (
  kullanici_id uuid,
  kullanici_turu public.kullanici_turu,
  ad text,
  soyad text,
  aal text,
  panel_oturumu_gecerli boolean,
  terminal_id uuid,
  terminal_kodu text,
  kampus_girisi public.kampus_girisi
)
language sql
stable
security definer
set search_path = ''
as $$
  select k.kullanici_id, k.kullanici_turu, k.ad, k.soyad,
         coalesce(auth.jwt() ->> 'aal', 'aal1'),
         public.panel_oturumu_gecerli(),
         t.terminal_id, t.kod, t.kampus_girisi
  from public.kullanicilar k
  left join public.guvenlik_terminalleri t on t.terminal_id = public.aktif_terminal_id()
  where k.kullanici_id = auth.uid() and k.aktif;
$$;
