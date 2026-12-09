-- =====================================================================
-- 09 · Erişim karar motoru (kart, ziyaretçi kartı, plaka, QR)
-- Bu fonksiyonlar yalnızca service_role tarafından (cihaz geçidi Edge
-- Function'ı) veya içerideki security definer RPC'lerden çağrılır.
-- Hiçbir karar istemciye bırakılmaz; doğrulanamayan istek onaylanmaz.
-- =====================================================================

-- Sonuç tipi
create type public.erisim_karari as (
  erisim_kaydi_id uuid,
  sonuc public.erisim_sonucu,
  ret_nedeni public.ret_nedeni,
  kullanici_adi text,
  tekrar boolean
);

-- Daha önce işlenmiş olay kimliği için mevcut kararı döndürür (idempotentlik).
create or replace function public.mevcut_erisim_karari(p_olay_kimligi uuid)
returns public.erisim_karari
language sql
stable
security definer
set search_path = ''
as $$
  select (e.erisim_kaydi_id, e.sonuc, e.ret_nedeni, nullif(concat_ws(' ', k.ad, k.soyad), ''), true)::public.erisim_karari
  from public.erisim_kayitlari e
  left join public.kullanicilar k on k.kullanici_id = e.kullanici_id
  where e.olay_kimligi = p_olay_kimligi;
$$;

-- ---------------------------------------------------------------------
-- Kart okutma (kalıcı kart veya geçici ziyaretçi kartı)
-- ---------------------------------------------------------------------
create or replace function public.kart_okutma_degerlendir(
  p_olay_kimligi uuid,
  p_kampus_girisi public.kampus_girisi,  -- kimliği doğrulanmış denetleyicinin girişi
  p_okuyucu_kodu text,
  p_kart_uid text,
  p_olay_zamani timestamptz default now()
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_karar public.erisim_karari;
  v_okuyucu record;
  v_uid text := upper(btrim(p_kart_uid));
  v_kart public.kartlar;
  v_kullanici public.kullanicilar;
  v_zk public.ziyaretci_kartlari;
  v_ziyaret public.ziyaretler;
  v_sonuc public.erisim_sonucu := 'izin';
  v_neden public.ret_nedeni;
  v_kaynak public.erisim_kaynagi := 'kart';
  v_id uuid;
begin
  v_karar := public.mevcut_erisim_karari(p_olay_kimligi);
  if v_karar.erisim_kaydi_id is not null then
    return v_karar;
  end if;

  if p_olay_zamani > now() + interval '1 minute' then
    raise exception 'Olay zamanı gelecekte olamaz.' using errcode = '22023';
  end if;

  select o.okuyucu_id, o.yon, o.aktif as okuyucu_aktif, t.turnike_id, t.kampus_girisi, t.aktif as turnike_aktif
    into v_okuyucu
  from public.kart_okuyuculari o join public.turnikeler t using (turnike_id)
  where o.kod = p_okuyucu_kodu;
  if v_okuyucu.okuyucu_id is null or v_okuyucu.kampus_girisi <> p_kampus_girisi then
    raise exception 'Okuyucu bulunamadı veya bu denetleyiciye ait değil: %', p_okuyucu_kodu using errcode = '42501';
  end if;

  select * into v_kart from public.kartlar where kart_uid = v_uid;
  if v_kart.kart_id is not null then
    select * into v_kullanici from public.kullanicilar where kullanici_id = v_kart.kullanici_id;
  else
    select * into v_zk from public.ziyaretci_kartlari where kart_uid = v_uid;
    if v_zk.ziyaretci_karti_id is not null then
      v_kaynak := 'ziyaretci_karti';
      select * into v_ziyaret from public.ziyaretler
       where ziyaretci_karti_id = v_zk.ziyaretci_karti_id and cikis_zamani is null;
    end if;
  end if;

  if not (v_okuyucu.okuyucu_aktif and v_okuyucu.turnike_aktif) then
    v_sonuc := 'ret'; v_neden := 'nokta_pasif';
  elsif v_okuyucu.yon = 'cikis' then
    v_sonuc := 'izin'; -- çıkış her zaman serbest
  elsif v_kart.kart_id is null and v_zk.ziyaretci_karti_id is null then
    v_sonuc := 'ret'; v_neden := 'bilinmeyen_kart';
  elsif v_kart.kart_id is not null and v_kart.durum <> 'aktif' then
    v_sonuc := 'ret'; v_neden := 'pasif_kart';
  elsif v_kart.kart_id is not null and not v_kullanici.aktif then
    v_sonuc := 'ret'; v_neden := 'pasif_kullanici';
  elsif v_zk.ziyaretci_karti_id is not null and not v_zk.aktif then
    v_sonuc := 'ret'; v_neden := 'pasif_kart';
  elsif v_zk.ziyaretci_karti_id is not null and v_ziyaret.ziyaret_id is null then
    v_sonuc := 'ret'; v_neden := 'ziyaret_bulunamadi';
  elsif not public.calisma_saati_acik_mi(p_olay_zamani) then
    v_sonuc := 'ret'; v_neden := 'kapali_saat';
  end if;

  insert into public.erisim_kayitlari (
    olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, ret_nedeni, kaynak, kampus_girisi,
    turnike_id, okuyucu_id, kullanici_id, kart_id, ziyaretci_karti_id, ziyaret_id, kart_uid_snapshot,
    onceki_ozet, kayit_ozeti
  ) values (
    p_olay_kimligi, public.aktif_donem_id(), p_olay_zamani, 'yaya', v_okuyucu.yon, v_sonuc, v_neden, v_kaynak, v_okuyucu.kampus_girisi,
    v_okuyucu.turnike_id, v_okuyucu.okuyucu_id, v_kart.kullanici_id, v_kart.kart_id, v_zk.ziyaretci_karti_id, v_ziyaret.ziyaret_id, v_uid,
    '', ''
  ) returning erisim_kaydi_id into v_id;

  if v_sonuc = 'izin' then
    update public.turnikeler set son_acilma_zamani = p_olay_zamani where turnike_id = v_okuyucu.turnike_id;
    -- Ziyaretçi kartıyla çıkış: açık ziyaret oturumu kapanır.
    if v_okuyucu.yon = 'cikis' and v_ziyaret.ziyaret_id is not null then
      update public.ziyaretler set cikis_zamani = p_olay_zamani where ziyaret_id = v_ziyaret.ziyaret_id;
    end if;
  end if;

  return (v_id, v_sonuc, v_neden, nullif(concat_ws(' ', v_kullanici.ad, v_kullanici.soyad), ''), false)::public.erisim_karari;
end;
$$;

-- ---------------------------------------------------------------------
-- Plaka değerlendirme (ortak iç fonksiyon). Kaynak: cihaz (otomatik ANPR)
-- veya güvenlik görevlisinin manuel plaka girişi.
-- ---------------------------------------------------------------------
create or replace function public.plaka_degerlendir_ic(
  p_olay_kimligi uuid,
  p_bariyer_id uuid,
  p_plaka text,
  p_yon public.gecis_yonu,
  p_plaka_kaynagi public.plaka_kaynagi,
  p_guven_skoru numeric,
  p_kaynak_cihaz text,
  p_olay_zamani timestamptz,
  p_guvenlik_id uuid,
  p_terminal_id uuid
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_karar public.erisim_karari;
  v_bariyer public.arac_bariyerleri;
  v_plaka text := public.plaka_normalize(p_plaka);
  v_arac public.araclar;
  v_kullanici public.kullanicilar;
  v_sonuc public.erisim_sonucu := 'izin';
  v_neden public.ret_nedeni;
  v_id uuid;
begin
  v_karar := public.mevcut_erisim_karari(p_olay_kimligi);
  if v_karar.erisim_kaydi_id is not null then
    return v_karar;
  end if;
  if length(v_plaka) < 4 then
    raise exception 'Plaka geçersiz.' using errcode = '22023';
  end if;

  select * into v_bariyer from public.arac_bariyerleri where bariyer_id = p_bariyer_id;
  if v_bariyer.bariyer_id is null then
    raise exception 'Bariyer bulunamadı.' using errcode = '22023';
  end if;

  select * into v_arac from public.araclar where plaka = v_plaka;
  if v_arac.arac_id is not null then
    select * into v_kullanici from public.kullanicilar where kullanici_id = v_arac.kullanici_id;
  end if;

  if not v_bariyer.aktif then
    v_sonuc := 'ret'; v_neden := 'nokta_pasif';
  elsif p_yon = 'cikis' then
    v_sonuc := 'izin';
  elsif v_arac.arac_id is null then
    v_sonuc := 'ret'; v_neden := 'bilinmeyen_plaka';
  elsif not v_kullanici.aktif then
    v_sonuc := 'ret'; v_neden := 'pasif_kullanici';
  elsif not exists (
    select 1 from public.arac_izinleri i
    where i.arac_id = v_arac.arac_id and i.iptal_zamani is null
      and p_olay_zamani >= i.baslangic_zamani and p_olay_zamani < i.bitis_zamani
  ) then
    v_sonuc := 'ret'; v_neden := 'arac_izni_yok';
  elsif not public.calisma_saati_acik_mi(p_olay_zamani) then
    v_sonuc := 'ret'; v_neden := 'kapali_saat';
  end if;

  insert into public.erisim_kayitlari (
    olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, ret_nedeni, kaynak, kampus_girisi,
    bariyer_id, kullanici_id, arac_id, plaka_snapshot, islem_yapan_guvenlik_id, terminal_id,
    onceki_ozet, kayit_ozeti
  ) values (
    p_olay_kimligi, public.aktif_donem_id(), p_olay_zamani, 'arac', p_yon, v_sonuc, v_neden, 'plaka', v_bariyer.kampus_girisi,
    v_bariyer.bariyer_id, v_arac.kullanici_id, v_arac.arac_id, v_plaka, p_guvenlik_id, p_terminal_id,
    '', ''
  ) returning erisim_kaydi_id into v_id;

  insert into public.plaka_okuma_kayitlari (erisim_kaydi_id, bariyer_id, okunan_plaka, normalize_plaka, kaynak, guven_skoru, kaynak_cihaz, okuma_zamani)
  values (v_id, v_bariyer.bariyer_id, p_plaka, v_plaka, p_plaka_kaynagi, p_guven_skoru, p_kaynak_cihaz, p_olay_zamani);

  if v_sonuc = 'izin' then
    update public.arac_bariyerleri set son_acilma_zamani = p_olay_zamani where bariyer_id = v_bariyer.bariyer_id;
    if p_terminal_id is not null then
      insert into public.kapi_komutlari (erisim_kaydi_id, bariyer_id, yon) values (v_id, v_bariyer.bariyer_id, p_yon);
    end if;
  end if;

  return (v_id, v_sonuc, v_neden, nullif(concat_ws(' ', v_kullanici.ad, v_kullanici.soyad), ''), false)::public.erisim_karari;
end;
$$;

-- Cihaz (gelecekte ANPR/LPR) kaynaklı plaka okuması — service_role.
create or replace function public.plaka_okuma_degerlendir(
  p_olay_kimligi uuid,
  p_kampus_girisi public.kampus_girisi,
  p_bariyer_kodu text,
  p_plaka text,
  p_yon public.gecis_yonu,
  p_guven_skoru numeric default null,
  p_kaynak_cihaz text default null,
  p_olay_zamani timestamptz default now()
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bariyer_id uuid;
begin
  select bariyer_id into v_bariyer_id from public.arac_bariyerleri where kod = p_bariyer_kodu and kampus_girisi = p_kampus_girisi;
  if v_bariyer_id is null then
    raise exception 'Bariyer bulunamadı veya bu denetleyiciye ait değil: %', p_bariyer_kodu using errcode = '42501';
  end if;
  return public.plaka_degerlendir_ic(p_olay_kimligi, v_bariyer_id, p_plaka, p_yon, 'otomatik', p_guven_skoru, p_kaynak_cihaz, p_olay_zamani, null, null);
end;
$$;

-- ---------------------------------------------------------------------
-- QR — Akış 1: mobil uygulama dinamik QR üretir, okuyucu okur.
-- ---------------------------------------------------------------------
create or replace function public.qr_kodu_olustur()
returns table (belirtec text, son_gecerlilik timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tur public.kullanici_turu := public.mevcut_kullanici_turu();
  v_belirtec text;
  v_son timestamptz;
begin
  if v_tur is null then
    raise exception 'Aktif bir kullanıcı oturumu gerekir.' using errcode = '42501';
  end if;
  if not coalesce((select qr_aktif from public.qr_rol_ayarlari where kullanici_turu = v_tur), false) then
    raise exception 'QR ile geçiş bu kullanıcı türü için kapalı.' using errcode = '42501';
  end if;
  -- Basit hız sınırı: dakikada en fazla 12 QR.
  if (select count(*) from public.qr_kodlari q where q.kullanici_id = auth.uid() and q.olusturma_zamani > now() - interval '1 minute') >= 12 then
    raise exception 'Çok fazla QR isteği. Lütfen biraz bekleyin.' using errcode = '54000';
  end if;
  -- Önceki kullanılmamış QR'ler hemen geçersiz olur: aynı anda tek geçerli QR.
  update public.qr_kodlari q set son_gecerlilik = now()
   where q.kullanici_id = auth.uid() and q.kullanim_zamani is null and q.son_gecerlilik > now();

  v_belirtec := encode(extensions.gen_random_bytes(24), 'hex');
  v_son := now() + make_interval(secs => (select qr_gecerlilik_saniye from public.sistem_ayarlari));
  insert into public.qr_kodlari (kullanici_id, belirtec_ozeti, son_gecerlilik)
  values (auth.uid(), encode(extensions.digest(v_belirtec, 'sha256'), 'hex'), v_son);
  return query select 'USS1:' || v_belirtec, v_son;
end;
$$;

-- QR doğrulama ortak iç fonksiyonu
create or replace function public.qr_karari_kaydet(
  p_olay_kimligi uuid,
  p_okuyucu_id uuid,
  p_kullanici_id uuid,
  p_neden public.ret_nedeni,  -- önceden belirlenmiş ret (null = değerlendir)
  p_olay_zamani timestamptz,
  p_komut_olustur boolean
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_okuyucu record;
  v_kullanici public.kullanicilar;
  v_sonuc public.erisim_sonucu := 'izin';
  v_neden public.ret_nedeni := p_neden;
  v_id uuid;
begin
  select o.okuyucu_id, o.yon, o.aktif and t.aktif as aktif, t.turnike_id, t.kampus_girisi into v_okuyucu
  from public.kart_okuyuculari o join public.turnikeler t using (turnike_id) where o.okuyucu_id = p_okuyucu_id;
  select * into v_kullanici from public.kullanicilar where kullanici_id = p_kullanici_id;

  if v_neden is null then
    if not v_okuyucu.aktif then
      v_neden := 'nokta_pasif';
    elsif not v_kullanici.aktif then
      v_neden := 'pasif_kullanici';
    elsif not coalesce((select qr_aktif from public.qr_rol_ayarlari where kullanici_turu = v_kullanici.kullanici_turu), false) then
      v_neden := 'qr_rol_kapali';
    elsif v_okuyucu.yon = 'giris' and not public.calisma_saati_acik_mi(p_olay_zamani) then
      v_neden := 'kapali_saat';
    end if;
  end if;
  if v_neden is not null then
    v_sonuc := 'ret';
  end if;

  insert into public.erisim_kayitlari (
    olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, ret_nedeni, kaynak, kampus_girisi,
    turnike_id, okuyucu_id, kullanici_id, onceki_ozet, kayit_ozeti
  ) values (
    p_olay_kimligi, public.aktif_donem_id(), p_olay_zamani, 'yaya', v_okuyucu.yon, v_sonuc, v_neden, 'qr', v_okuyucu.kampus_girisi,
    v_okuyucu.turnike_id, v_okuyucu.okuyucu_id, v_kullanici.kullanici_id, '', ''
  ) returning erisim_kaydi_id into v_id;

  if v_sonuc = 'izin' then
    update public.turnikeler set son_acilma_zamani = p_olay_zamani where turnike_id = v_okuyucu.turnike_id;
    if p_komut_olustur then
      insert into public.kapi_komutlari (erisim_kaydi_id, turnike_id, yon) values (v_id, v_okuyucu.turnike_id, v_okuyucu.yon);
    end if;
  end if;
  return (v_id, v_sonuc, v_neden, nullif(concat_ws(' ', v_kullanici.ad, v_kullanici.soyad), ''), false)::public.erisim_karari;
end;
$$;

-- Okuyucunun okuduğu mobil QR'yi doğrular — service_role (cihaz geçidi).
create or replace function public.qr_okutma_degerlendir(
  p_olay_kimligi uuid,
  p_kampus_girisi public.kampus_girisi,
  p_okuyucu_kodu text,
  p_qr_icerigi text,
  p_olay_zamani timestamptz default now()
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_karar public.erisim_karari;
  v_okuyucu_id uuid;
  v_qr public.qr_kodlari;
  v_neden public.ret_nedeni;
  v_belirtec text;
begin
  v_karar := public.mevcut_erisim_karari(p_olay_kimligi);
  if v_karar.erisim_kaydi_id is not null then
    return v_karar;
  end if;

  select o.okuyucu_id into v_okuyucu_id
  from public.kart_okuyuculari o join public.turnikeler t using (turnike_id)
  where o.kod = p_okuyucu_kodu and t.kampus_girisi = p_kampus_girisi;
  if v_okuyucu_id is null then
    raise exception 'Okuyucu bulunamadı veya bu denetleyiciye ait değil: %', p_okuyucu_kodu using errcode = '42501';
  end if;

  v_belirtec := case when p_qr_icerigi like 'USS1:%' then substr(p_qr_icerigi, 6) else null end;
  -- Kullanım işareti atomik: yalnızca ilk okuma kullanılmamış satırı günceller.
  update public.qr_kodlari q
     set kullanim_zamani = p_olay_zamani, kullanan_okuyucu_id = v_okuyucu_id
   where q.belirtec_ozeti = encode(extensions.digest(coalesce(v_belirtec, ''), 'sha256'), 'hex')
     and q.kullanim_zamani is null
     and q.son_gecerlilik > p_olay_zamani
  returning * into v_qr;

  if v_qr.qr_kodu_id is null then
    select * into v_qr from public.qr_kodlari
     where belirtec_ozeti = encode(extensions.digest(coalesce(v_belirtec, ''), 'sha256'), 'hex');
    if v_qr.qr_kodu_id is null then
      v_neden := 'qr_gecersiz';
    elsif v_qr.kullanim_zamani is not null then
      v_neden := 'qr_tekrar_kullanim';
    else
      v_neden := 'qr_suresi_doldu';
    end if;
  end if;

  if v_qr.qr_kodu_id is null then
    -- Tanınmayan QR: kişi bilinmez, kayıt yine oluşur.
    insert into public.erisim_kayitlari (
      olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, ret_nedeni, kaynak, kampus_girisi,
      turnike_id, okuyucu_id, onceki_ozet, kayit_ozeti
    )
    select p_olay_kimligi, public.aktif_donem_id(), p_olay_zamani, 'yaya', o.yon, 'ret', v_neden, 'qr', t.kampus_girisi,
           t.turnike_id, o.okuyucu_id, '', ''
    from public.kart_okuyuculari o join public.turnikeler t using (turnike_id) where o.okuyucu_id = v_okuyucu_id
    returning erisim_kaydi_id into v_karar.erisim_kaydi_id;
    return (v_karar.erisim_kaydi_id, 'ret'::public.erisim_sonucu, v_neden, null::text, false)::public.erisim_karari;
  end if;

  return public.qr_karari_kaydet(p_olay_kimligi, v_okuyucu_id, v_qr.kullanici_id, v_neden, p_olay_zamani, false);
end;
$$;

-- ---------------------------------------------------------------------
-- QR — Akış 2: okuyucu challenge QR gösterir, mobil uygulama yanıtlar.
-- ---------------------------------------------------------------------
create or replace function public.qr_challenge_olustur(
  p_kampus_girisi public.kampus_girisi,
  p_okuyucu_kodu text
)
returns table (challenge_id uuid, qr_icerigi text, son_gecerlilik timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_okuyucu_id uuid;
  v_nonce text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
  v_son timestamptz := now() + make_interval(secs => (select qr_gecerlilik_saniye from public.sistem_ayarlari));
begin
  select o.okuyucu_id into v_okuyucu_id
  from public.kart_okuyuculari o join public.turnikeler t using (turnike_id)
  where o.kod = p_okuyucu_kodu and t.kampus_girisi = p_kampus_girisi and o.aktif and t.aktif;
  if v_okuyucu_id is null then
    raise exception 'Okuyucu bulunamadı, pasif veya bu denetleyiciye ait değil: %', p_okuyucu_kodu using errcode = '42501';
  end if;
  -- Aynı okuyucunun önceki kullanılmamış challenge'ları geçersizleşir.
  update public.qr_challengeleri c set son_gecerlilik = now()
   where c.okuyucu_id = v_okuyucu_id and c.kullanim_zamani is null and c.son_gecerlilik > now();
  insert into public.qr_challengeleri (okuyucu_id, nonce_ozeti, son_gecerlilik)
  values (v_okuyucu_id, encode(extensions.digest(v_nonce, 'sha256'), 'hex'), v_son)
  returning qr_challengeleri.challenge_id into v_id;
  return query select v_id, 'USSC1:' || v_id::text || ':' || v_nonce, v_son;
end;
$$;

-- Mobil uygulama (oturum açmış kullanıcı) challenge'ı yanıtlar.
create or replace function public.qr_challenge_yanitla(p_qr_icerigi text)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parca text[];
  v_challenge_id uuid;
  v_nonce text;
  v_c public.qr_challengeleri;
  v_neden public.ret_nedeni;
begin
  if public.mevcut_kullanici_turu() is null then
    raise exception 'Aktif bir kullanıcı oturumu gerekir.' using errcode = '42501';
  end if;
  v_parca := string_to_array(coalesce(p_qr_icerigi, ''), ':');
  if array_length(v_parca, 1) <> 3 or v_parca[1] <> 'USSC1' or v_parca[2] !~ '^[0-9a-f-]{36}$' then
    raise exception 'Geçersiz geçiş QR kodu.' using errcode = '22023';
  end if;
  v_challenge_id := v_parca[2]::uuid;
  v_nonce := v_parca[3];

  update public.qr_challengeleri c
     set kullanim_zamani = now(), kullanan_kullanici_id = auth.uid()
   where c.challenge_id = v_challenge_id
     and c.nonce_ozeti = encode(extensions.digest(v_nonce, 'sha256'), 'hex')
     and c.kullanim_zamani is null
     and c.son_gecerlilik > now()
  returning * into v_c;

  if v_c.challenge_id is null then
    select * into v_c from public.qr_challengeleri c
     where c.challenge_id = v_challenge_id and c.nonce_ozeti = encode(extensions.digest(v_nonce, 'sha256'), 'hex');
    if v_c.challenge_id is null then
      raise exception 'Geçersiz geçiş QR kodu.' using errcode = '22023';
    end if;
    v_neden := case when v_c.kullanim_zamani is not null then 'qr_tekrar_kullanim' else 'qr_suresi_doldu' end;
  end if;

  return public.qr_karari_kaydet(gen_random_uuid(), v_c.okuyucu_id, auth.uid(), v_neden, now(), v_neden is null);
end;
$$;
