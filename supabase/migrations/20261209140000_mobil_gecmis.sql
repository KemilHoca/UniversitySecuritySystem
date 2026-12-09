-- =====================================================================
-- 21 · Mobil uygulama: kullanıcının kendi geçiş geçmişi
-- Öğrenci/personel kapı envanterini (turnikeler, bariyerler) okuyamaz; bu RPC
-- yalnızca oturum açan kullanıcının kendi kayıtlarını, kapı kodlarıyla birlikte
-- döndürür (aktif demo dönemi). Başka kullanıcının verisine erişim yoktur.
-- =====================================================================

create or replace function public.gecis_gecmisim(p_limit integer default 50, p_once_sira_no bigint default null)
returns table (
  sira_no bigint,
  olay_zamani timestamptz,
  gecis_turu public.gecis_turu,
  yon public.gecis_yonu,
  sonuc public.erisim_sonucu,
  ret_nedeni public.ret_nedeni,
  kaynak public.erisim_kaynagi,
  kampus_girisi public.kampus_girisi,
  nokta_kodu text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.kullanicilar k where k.kullanici_id = auth.uid()) then
    raise exception 'Oturum gerekli.' using errcode = '42501';
  end if;
  return query
  select e.sira_no, e.olay_zamani, e.gecis_turu, e.yon, e.sonuc, e.ret_nedeni, e.kaynak, e.kampus_girisi, coalesce(t.kod, b.kod)
  from public.erisim_kayitlari e
  left join public.turnikeler t on t.turnike_id = e.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = e.bariyer_id
  where e.kullanici_id = auth.uid()
    and e.donem_id = public.aktif_donem_id()
    and (p_once_sira_no is null or e.sira_no < p_once_sira_no)
  order by e.olay_zamani desc, e.sira_no desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke execute on function public.gecis_gecmisim(integer, bigint) from public, anon;
grant execute on function public.gecis_gecmisim(integer, bigint) to authenticated, service_role;
