-- =====================================================================
-- 18 · Düzeltme: şüpheli geçiş uyarısında yinelenen uyarı kontrolü yalnızca
-- yeni olayın 20 sn'lik penceresine bakar (üst sınır eklendi). Önceden, daha
-- sonraki bir zamanda üretilmiş bir uyarı, geçmiş zamanlı (ör. çevrimdışı
-- aktarılan) olaylar için gerekli uyarıyı engelleyebiliyordu.
-- =====================================================================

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
  v_kisi text;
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
      and k.olay_zamani <= new.olay_zamani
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

  select nullif(concat_ws(' ', k.ad, k.soyad), '') into v_kisi from public.kullanicilar k where k.kullanici_id = new.kullanici_id;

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
        'kisi_adi', v_kisi,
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
