-- =====================================================================
-- 16 · Denetleyici anahtarı: sunucu tarafı kurulum fonksiyonu
-- Yönetici panelindeki denetleyici_anahtari_olustur() yönetici + MFA ister.
-- Yerel geliştirme kurulum betiği (simulator/scripts/yerel-kurulum.ts)
-- yalnızca YEREL yığının service_role anahtarıyla bu fonksiyonu çağırır.
-- İşlem yine denetim kaydına yazılır (islem_yapan = sistem).
-- =====================================================================

create or replace function public.denetleyici_anahtari_olustur_sunucu(p_kod text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_anahtar text := 'uss_dk_' || encode(extensions.gen_random_bytes(32), 'hex');
begin
  update public.donanim_denetleyicileri
     set anahtar_ozeti = encode(extensions.digest(v_anahtar, 'sha256'), 'hex'), anahtar_olusturma_tarihi = now()
   where kod = p_kod
  returning denetleyici_id into v_id;
  if v_id is null then
    raise exception 'Denetleyici bulunamadı: %', p_kod using errcode = '22023';
  end if;
  perform public.denetim_kaydi_ekle('denetleyici_anahtari_olusturuldu', 'donanim_denetleyicileri', v_id,
    jsonb_build_object('kaynak', 'sunucu_kurulum'), null);
  return v_anahtar;
end;
$$;

revoke execute on function public.denetleyici_anahtari_olustur_sunucu(text) from public, anon, authenticated;
grant execute on function public.denetleyici_anahtari_olustur_sunucu(text) to service_role;
