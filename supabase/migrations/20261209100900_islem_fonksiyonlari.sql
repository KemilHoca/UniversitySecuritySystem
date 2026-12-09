-- =====================================================================
-- 10 · Güvenlik, yönetici, kullanıcı ve cihaz geçidi işlemleri (RPC)
-- Tüm yazma işlemleri bu security definer fonksiyonlardan geçer; istemci
-- rollerinin tablolara doğrudan INSERT/UPDATE/DELETE yetkisi yoktur.
-- =====================================================================

-- =====================================================================
-- GÜVENLİK TERMİNALİ
-- =====================================================================

-- Kapı manuel açma (yalnızca aktif terminalin kapsamındaki kapılar).
-- Yönetici bu fonksiyonu kullanamaz: aktif terminal oturumu yoktur.
create or replace function public.kapi_manuel_ac(
  p_turnike_id uuid default null,
  p_bariyer_id uuid default null,
  p_yon public.gecis_yonu default 'giris',
  p_neden public.gelis_nedeni default null,
  p_neden_detayi text default null,
  p_kullanici_id uuid default null,  -- biliniyorsa geçen üniversite mensubu (istisnai giriş)
  p_plaka text default null           -- farklı araçla gelen kişi için o geçişe özel plaka
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terminal uuid := public.guvenlik_terminali_gerekli();
  v_kampus public.kampus_girisi;
  v_plaka text := nullif(public.plaka_normalize(p_plaka), '');
  v_arac_id uuid;
  v_istisna boolean;
  v_id uuid;
begin
  if num_nonnulls(p_turnike_id, p_bariyer_id) <> 1 then
    raise exception 'Tam olarak bir turnike veya bir bariyer seçilmelidir.' using errcode = '22023';
  end if;
  if not public.terminal_kapiya_yetkili_mi(v_terminal, p_turnike_id, p_bariyer_id) then
    raise exception 'Bu kapı aktif terminalin yetki kapsamında değil. Yalnızca kendi kulübenize bağlı kapıları açabilirsiniz.' using errcode = '42501';
  end if;
  if p_plaka is not null and p_bariyer_id is null then
    raise exception 'Plaka yalnızca araç bariyeri işlemlerinde girilebilir.' using errcode = '22023';
  end if;
  if p_kullanici_id is not null and not exists (select 1 from public.kullanicilar where kullanici_id = p_kullanici_id) then
    raise exception 'Kullanıcı bulunamadı.' using errcode = '22023';
  end if;

  select kampus_girisi into v_kampus from public.guvenlik_terminalleri where terminal_id = v_terminal;
  if v_plaka is not null then
    select arac_id into v_arac_id from public.araclar where plaka = v_plaka;
  end if;
  v_istisna := (p_yon = 'giris' and not public.calisma_saati_acik_mi(now())) or v_plaka is not null;

  insert into public.erisim_kayitlari (
    olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi,
    turnike_id, bariyer_id, kullanici_id, arac_id, plaka_snapshot,
    islem_yapan_guvenlik_id, terminal_id, manuel_neden, manuel_neden_detayi, istisna, onceki_ozet, kayit_ozeti
  ) values (
    gen_random_uuid(), public.aktif_donem_id(), now(), case when p_turnike_id is not null then 'yaya' else 'arac' end::public.gecis_turu,
    p_yon, 'izin', 'manuel', v_kampus,
    p_turnike_id, p_bariyer_id, p_kullanici_id, v_arac_id, v_plaka,
    auth.uid(), v_terminal, p_neden, nullif(btrim(coalesce(p_neden_detayi, '')), ''), v_istisna, '', ''
  ) returning erisim_kaydi_id into v_id;

  insert into public.kapi_komutlari (erisim_kaydi_id, turnike_id, bariyer_id, yon) values (v_id, p_turnike_id, p_bariyer_id, p_yon);
  if p_turnike_id is not null then
    update public.turnikeler set son_acilma_zamani = now() where turnike_id = p_turnike_id;
  else
    update public.arac_bariyerleri set son_acilma_zamani = now() where bariyer_id = p_bariyer_id;
  end if;
  return v_id;
end;
$$;

-- Güvenlik görevlisinin manuel plaka girişi ile araç kontrolü.
-- İzin çıkarsa kapı komutu üretilir; ret ise görevli istisnai açma yapabilir.
create or replace function public.guvenlik_plaka_kontrol(
  p_bariyer_id uuid,
  p_plaka text,
  p_yon public.gecis_yonu default 'giris'
)
returns public.erisim_karari
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terminal uuid := public.guvenlik_terminali_gerekli();
begin
  if not public.terminal_kapiya_yetkili_mi(v_terminal, null, p_bariyer_id) then
    raise exception 'Bu bariyer aktif terminalin yetki kapsamında değil.' using errcode = '42501';
  end if;
  return public.plaka_degerlendir_ic(gen_random_uuid(), p_bariyer_id, p_plaka, p_yon, 'manuel', null, null, now(), auth.uid(), v_terminal);
end;
$$;

-- Ziyaretçi araması (tekrar gelenler için). Kişisel veriler döndürülmez.
create or replace function public.ziyaretci_ara(p_arama text)
returns table (ziyaretci_id uuid, ad text, soyad text, kurum_adi text, tekrarlayan boolean, son_ziyaret timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.yonetici_veya_guvenlik_mi() then
    raise exception 'Yetkisiz işlem.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_arama, ''))) < 2 then
    return;
  end if;
  return query
  select z.ziyaretci_id, z.ad, z.soyad, z.kurum_adi, z.tekrarlayan,
         (select max(v.giris_zamani) from public.ziyaretler v where v.ziyaretci_id = z.ziyaretci_id)
  from public.ziyaretciler z
  where (z.ad || ' ' || z.soyad) ilike '%' || btrim(p_arama) || '%'
     or z.kurum_adi ilike '%' || btrim(p_arama) || '%'
  order by z.soyad, z.ad
  limit 25;
end;
$$;

-- Açık ziyaret oturumları (yalnızca ziyaretçi çıkış işlemi için; arama zorunlu
-- değildir ama sonuç sınırlıdır). Telefon / T.C. kimlik no döndürülmez.
create or replace function public.acik_ziyaretleri_ara(p_arama text default null)
returns table (
  ziyaret_id uuid, ziyaretci_id uuid, ad text, soyad text, kurum_adi text,
  gelis_nedeni public.gelis_nedeni, neden_detayi text, ziyaret_edilen_kisi text, ziyaret_edilen_birim text,
  ziyaretci_karti_etiketi text, arac_plakasi text, giris_zamani timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.yonetici_veya_guvenlik_mi() then
    raise exception 'Yetkisiz işlem.' using errcode = '42501';
  end if;
  return query
  select v.ziyaret_id, z.ziyaretci_id, z.ad, z.soyad, z.kurum_adi, v.gelis_nedeni, v.neden_detayi,
         v.ziyaret_edilen_kisi, v.ziyaret_edilen_birim, k.etiket, v.arac_plakasi, v.giris_zamani
  from public.ziyaretler v
  join public.ziyaretciler z using (ziyaretci_id)
  left join public.ziyaretci_kartlari k using (ziyaretci_karti_id)
  where v.cikis_zamani is null
    and (p_arama is null or length(btrim(p_arama)) = 0
         or (z.ad || ' ' || z.soyad) ilike '%' || btrim(p_arama) || '%'
         or k.etiket ilike '%' || btrim(p_arama) || '%'
         or v.arac_plakasi ilike '%' || public.plaka_normalize(p_arama) || '%')
  order by v.giris_zamani desc
  limit 50;
end;
$$;

-- Ziyaretçi girişi: ziyaret oturumu açar; kapı seçilmişse geçişi kaydedip
-- kapı komutu üretir. Geliş nedeni ve detay her durumda zorunludur.
create or replace function public.ziyaretci_giris_kaydet(
  p_gelis_nedeni public.gelis_nedeni,
  p_neden_detayi text,
  p_ziyaret_edilen_kisi text default null,
  p_ziyaret_edilen_birim text default null,
  p_ziyaretci_id uuid default null,
  p_ad text default null,
  p_soyad text default null,
  p_telefon text default null,
  p_tc_kimlik_no text default null,
  p_kurum_adi text default null,
  p_tekrarlayan boolean default false,
  p_ziyaretci_karti_id uuid default null,
  p_arac_plakasi text default null,
  p_turnike_id uuid default null,
  p_bariyer_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terminal uuid := public.guvenlik_terminali_gerekli();
  v_kampus public.kampus_girisi;
  v_ziyaretci uuid := p_ziyaretci_id;
  v_ziyaret uuid;
  v_kayit uuid;
  v_plaka text := nullif(public.plaka_normalize(p_arac_plakasi), '');
begin
  if p_gelis_nedeni is null or length(btrim(coalesce(p_neden_detayi, ''))) < 3 then
    raise exception 'Ziyaretçi girişinde geliş nedeni ve en az 3 karakterlik ek detay zorunludur.' using errcode = '23514';
  end if;
  if coalesce(btrim(p_ziyaret_edilen_kisi), '') = '' and coalesce(btrim(p_ziyaret_edilen_birim), '') = '' then
    raise exception 'Ziyaret edilen kişi veya birim belirtilmelidir.' using errcode = '23514';
  end if;
  if num_nonnulls(p_turnike_id, p_bariyer_id) > 1 then
    raise exception 'En fazla bir kapı seçilebilir.' using errcode = '22023';
  end if;
  if num_nonnulls(p_turnike_id, p_bariyer_id) = 0 and p_ziyaretci_karti_id is null then
    raise exception 'Giriş için bir kapı seçilmeli veya geçici ziyaretçi kartı verilmelidir.' using errcode = '22023';
  end if;
  if num_nonnulls(p_turnike_id, p_bariyer_id) = 1 and not public.terminal_kapiya_yetkili_mi(v_terminal, p_turnike_id, p_bariyer_id) then
    raise exception 'Bu kapı aktif terminalin yetki kapsamında değil.' using errcode = '42501';
  end if;
  if p_ziyaretci_karti_id is not null and not exists (
    select 1 from public.ziyaretci_kartlari where ziyaretci_karti_id = p_ziyaretci_karti_id and aktif
  ) then
    raise exception 'Ziyaretçi kartı bulunamadı veya pasif.' using errcode = '22023';
  end if;

  if v_ziyaretci is null then
    if coalesce(btrim(p_ad), '') = '' or coalesce(btrim(p_soyad), '') = '' then
      raise exception 'Yeni ziyaretçi için ad ve soyad zorunludur.' using errcode = '23514';
    end if;
    insert into public.ziyaretciler (ad, soyad, telefon, tc_kimlik_no, kurum_adi, tekrarlayan, olusturan_kullanici_id)
    values (btrim(p_ad), btrim(p_soyad), nullif(btrim(p_telefon), ''), nullif(btrim(p_tc_kimlik_no), ''),
            nullif(btrim(p_kurum_adi), ''), coalesce(p_tekrarlayan, false), auth.uid())
    returning ziyaretci_id into v_ziyaretci;
  elsif not exists (select 1 from public.ziyaretciler where ziyaretci_id = v_ziyaretci) then
    raise exception 'Ziyaretçi bulunamadı.' using errcode = '22023';
  end if;

  select kampus_girisi into v_kampus from public.guvenlik_terminalleri where terminal_id = v_terminal;

  begin
    insert into public.ziyaretler (ziyaretci_id, gelis_nedeni, neden_detayi, ziyaret_edilen_kisi, ziyaret_edilen_birim,
                                   arac_plakasi, ziyaretci_karti_id, giris_terminal_id, giris_guvenlik_id)
    values (v_ziyaretci, p_gelis_nedeni, btrim(p_neden_detayi), nullif(btrim(p_ziyaret_edilen_kisi), ''),
            nullif(btrim(p_ziyaret_edilen_birim), ''), v_plaka, p_ziyaretci_karti_id, v_terminal, auth.uid())
    returning ziyaret_id into v_ziyaret;
  exception when unique_violation then
    raise exception 'Bu ziyaretçinin veya ziyaretçi kartının zaten açık bir ziyareti var.' using errcode = '23505';
  end;

  if num_nonnulls(p_turnike_id, p_bariyer_id) = 1 then
    insert into public.erisim_kayitlari (
      olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi,
      turnike_id, bariyer_id, ziyaretci_karti_id, ziyaret_id, plaka_snapshot,
      islem_yapan_guvenlik_id, terminal_id, manuel_neden, manuel_neden_detayi, istisna, onceki_ozet, kayit_ozeti
    ) values (
      gen_random_uuid(), public.aktif_donem_id(), now(), case when p_turnike_id is not null then 'yaya' else 'arac' end::public.gecis_turu,
      'giris', 'izin', 'manuel', v_kampus,
      p_turnike_id, p_bariyer_id, p_ziyaretci_karti_id, v_ziyaret, case when p_bariyer_id is not null then v_plaka end,
      auth.uid(), v_terminal, p_gelis_nedeni, btrim(p_neden_detayi), not public.calisma_saati_acik_mi(now()), '', ''
    ) returning erisim_kaydi_id into v_kayit;
    insert into public.kapi_komutlari (erisim_kaydi_id, turnike_id, bariyer_id, yon) values (v_kayit, p_turnike_id, p_bariyer_id, 'giris');
  end if;
  return v_ziyaret;
end;
$$;

-- Ziyaretçi çıkışı: oturumu kapatır, çıkış geçişini kaydeder.
create or replace function public.ziyaretci_cikis_kaydet(
  p_ziyaret_id uuid,
  p_turnike_id uuid default null,
  p_bariyer_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terminal uuid := public.guvenlik_terminali_gerekli();
  v_kampus public.kampus_girisi;
  v_ziyaret public.ziyaretler;
  v_kayit uuid;
begin
  if num_nonnulls(p_turnike_id, p_bariyer_id) <> 1 then
    raise exception 'Çıkış için tam olarak bir turnike veya bariyer seçilmelidir.' using errcode = '22023';
  end if;
  if not public.terminal_kapiya_yetkili_mi(v_terminal, p_turnike_id, p_bariyer_id) then
    raise exception 'Bu kapı aktif terminalin yetki kapsamında değil.' using errcode = '42501';
  end if;
  update public.ziyaretler set cikis_zamani = now(), cikis_terminal_id = v_terminal, cikis_guvenlik_id = auth.uid()
   where ziyaret_id = p_ziyaret_id and cikis_zamani is null
  returning * into v_ziyaret;
  if v_ziyaret.ziyaret_id is null then
    raise exception 'Açık ziyaret oturumu bulunamadı.' using errcode = '22023';
  end if;
  select kampus_girisi into v_kampus from public.guvenlik_terminalleri where terminal_id = v_terminal;

  insert into public.erisim_kayitlari (
    olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi,
    turnike_id, bariyer_id, ziyaretci_karti_id, ziyaret_id, plaka_snapshot,
    islem_yapan_guvenlik_id, terminal_id, onceki_ozet, kayit_ozeti
  ) values (
    gen_random_uuid(), public.aktif_donem_id(), now(), case when p_turnike_id is not null then 'yaya' else 'arac' end::public.gecis_turu,
    'cikis', 'izin', 'manuel', v_kampus,
    p_turnike_id, p_bariyer_id, v_ziyaret.ziyaretci_karti_id, v_ziyaret.ziyaret_id, case when p_bariyer_id is not null then v_ziyaret.arac_plakasi end,
    auth.uid(), v_terminal, '', ''
  ) returning erisim_kaydi_id into v_kayit;
  insert into public.kapi_komutlari (erisim_kaydi_id, turnike_id, bariyer_id, yon) values (v_kayit, p_turnike_id, p_bariyer_id, 'cikis');
  return v_kayit;
end;
$$;

-- =====================================================================
-- ERİŞİM KAYDI LİSTELEME (güvenlik: yalnızca bugün; yönetici: tümü)
-- =====================================================================
create or replace function public.erisim_kayitlarini_listele(
  p_baslangic timestamptz default null,
  p_bitis timestamptz default null,
  p_sadece_ret boolean default false,
  p_kampus_girisi public.kampus_girisi default null,
  p_arama text default null,
  p_donem_id uuid default null,
  p_limit integer default 200,
  p_once_sira_no bigint default null
)
returns table (
  erisim_kaydi_id uuid, sira_no bigint, olay_zamani timestamptz, gecis_turu public.gecis_turu, yon public.gecis_yonu,
  sonuc public.erisim_sonucu, ret_nedeni public.ret_nedeni, kaynak public.erisim_kaynagi, kampus_girisi public.kampus_girisi,
  nokta_kodu text, okuyucu_kodu text, kisi_adi text, kisi_turu text, kart_uid text, plaka text,
  islem_yapan text, terminal_kodu text, manuel_neden public.gelis_nedeni, manuel_neden_detayi text,
  istisna boolean, cevrimdisi boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yonetici boolean := public.yonetici_mi();
  v_bas timestamptz := p_baslangic;
  v_bit timestamptz := p_bitis;
  v_donem uuid := coalesce(p_donem_id, public.aktif_donem_id());
begin
  if not v_yonetici then
    if not public.guvenlik_mi() then
      raise exception 'Yetkisiz işlem.' using errcode = '42501';
    end if;
    -- Güvenlik görevlisi: yalnızca bugünün (İstanbul) kayıtları, aktif dönem.
    v_bas := public.bugun_baslangic();
    v_bit := v_bas + interval '1 day';
    v_donem := public.aktif_donem_id();
  end if;

  return query
  select e.erisim_kaydi_id, e.sira_no, e.olay_zamani, e.gecis_turu, e.yon, e.sonuc, e.ret_nedeni, e.kaynak, e.kampus_girisi,
         coalesce(t.kod, b.kod), o.kod,
         coalesce(nullif(concat_ws(' ', k.ad, k.soyad), ''), nullif(concat_ws(' ', z.ad, z.soyad), '')),
         case when k.kullanici_id is not null then k.kullanici_turu::text when z.ziyaretci_id is not null then 'ziyaretci' end,
         e.kart_uid_snapshot, e.plaka_snapshot,
         nullif(concat_ws(' ', g.ad, g.soyad), ''), tr.kod, e.manuel_neden, e.manuel_neden_detayi, e.istisna, e.cevrimdisi
  from public.erisim_kayitlari e
  left join public.turnikeler t on t.turnike_id = e.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = e.bariyer_id
  left join public.kart_okuyuculari o on o.okuyucu_id = e.okuyucu_id
  left join public.kullanicilar k on k.kullanici_id = e.kullanici_id
  left join public.ziyaretler v on v.ziyaret_id = e.ziyaret_id
  left join public.ziyaretciler z on z.ziyaretci_id = v.ziyaretci_id
  left join public.kullanicilar g on g.kullanici_id = e.islem_yapan_guvenlik_id
  left join public.guvenlik_terminalleri tr on tr.terminal_id = e.terminal_id
  where e.donem_id = v_donem
    and (v_bas is null or e.olay_zamani >= v_bas)
    and (v_bit is null or e.olay_zamani < v_bit)
    and (not p_sadece_ret or e.sonuc = 'ret')
    and (p_kampus_girisi is null or e.kampus_girisi = p_kampus_girisi)
    and (p_once_sira_no is null or e.sira_no < p_once_sira_no)
    and (p_arama is null or length(btrim(p_arama)) = 0
         or concat_ws(' ', k.ad, k.soyad, z.ad, z.soyad, e.kart_uid_snapshot, e.plaka_snapshot, t.kod, b.kod) ilike '%' || btrim(p_arama) || '%')
  order by e.olay_zamani desc, e.sira_no desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

-- Yönetici dışa aktarma: veri + denetim kaydı aynı işlemde. Ziyaretçi
-- telefon / T.C. kimlik no alanları hiçbir koşulda döndürülmez.
create or replace function public.erisim_kayitlarini_disa_aktar(
  p_baslangic timestamptz,
  p_bitis timestamptz,
  p_bicim text,
  p_donem_id uuid default null
)
returns table (
  sira_no bigint, olay_zamani timestamptz, gecis_turu public.gecis_turu, yon public.gecis_yonu,
  sonuc public.erisim_sonucu, ret_nedeni public.ret_nedeni, kaynak public.erisim_kaynagi, kampus_girisi public.kampus_girisi,
  nokta_kodu text, kisi_adi text, kisi_turu text, kart_uid text, plaka text,
  islem_yapan text, terminal_kodu text, manuel_neden public.gelis_nedeni, manuel_neden_detayi text,
  istisna boolean, cevrimdisi boolean, kayit_ozeti text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_donem uuid := coalesce(p_donem_id, public.aktif_donem_id());
  v_sayi bigint;
begin
  perform public.yonetici_gerekli();
  if p_bicim not in ('csv', 'xlsx') then
    raise exception 'Geçersiz dışa aktarma biçimi.' using errcode = '22023';
  end if;
  if p_baslangic is null or p_bitis is null or p_bitis <= p_baslangic then
    raise exception 'Geçerli bir tarih aralığı seçilmelidir.' using errcode = '22023';
  end if;
  if p_bitis - p_baslangic > interval '366 days' then
    raise exception 'Dışa aktarma aralığı en fazla 1 yıl olabilir.' using errcode = '22023';
  end if;

  select count(*) into v_sayi from public.erisim_kayitlari e
   where e.donem_id = v_donem and e.olay_zamani >= p_baslangic and e.olay_zamani < p_bitis;
  if v_sayi > 50000 then
    raise exception 'Seçilen aralıkta çok fazla kayıt var (%). Aralığı daraltın.', v_sayi using errcode = '54000';
  end if;

  perform public.denetim_kaydi_ekle('erisim_kayitlari_disa_aktarildi', 'erisim_kayitlari', null,
    jsonb_build_object('baslangic', p_baslangic, 'bitis', p_bitis, 'bicim', p_bicim, 'donem_id', v_donem, 'kayit_sayisi', v_sayi,
                       'cikarilan_alanlar', jsonb_build_array('ziyaretci_telefon', 'ziyaretci_tc_kimlik_no')));

  return query
  select e.sira_no, e.olay_zamani, e.gecis_turu, e.yon, e.sonuc, e.ret_nedeni, e.kaynak, e.kampus_girisi,
         coalesce(t.kod, b.kod),
         coalesce(nullif(concat_ws(' ', k.ad, k.soyad), ''), nullif(concat_ws(' ', z.ad, z.soyad), '')),
         case when k.kullanici_id is not null then k.kullanici_turu::text when z.ziyaretci_id is not null then 'ziyaretci' end,
         e.kart_uid_snapshot, e.plaka_snapshot,
         nullif(concat_ws(' ', g.ad, g.soyad), ''), tr.kod, e.manuel_neden, e.manuel_neden_detayi, e.istisna, e.cevrimdisi, e.kayit_ozeti
  from public.erisim_kayitlari e
  left join public.turnikeler t on t.turnike_id = e.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = e.bariyer_id
  left join public.kullanicilar k on k.kullanici_id = e.kullanici_id
  left join public.ziyaretler v on v.ziyaret_id = e.ziyaret_id
  left join public.ziyaretciler z on z.ziyaretci_id = v.ziyaretci_id
  left join public.kullanicilar g on g.kullanici_id = e.islem_yapan_guvenlik_id
  left join public.guvenlik_terminalleri tr on tr.terminal_id = e.terminal_id
  where e.donem_id = v_donem and e.olay_zamani >= p_baslangic and e.olay_zamani < p_bitis
  order by e.sira_no;
end;
$$;

-- =====================================================================
-- YÖNETİCİ İŞLEMLERİ
-- =====================================================================

create or replace function public.kart_ata(
  p_kullanici_id uuid,
  p_kart_uid text,
  p_eski_kart_durumu public.kart_durumu default 'degistirildi'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_eski uuid;
  v_yeni uuid;
begin
  if p_eski_kart_durumu = 'aktif' then
    raise exception 'Eski kart için pasif bir durum seçilmelidir.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.kullanicilar where kullanici_id = p_kullanici_id and aktif) then
    raise exception 'Kart yalnızca aktif kullanıcıya atanabilir.' using errcode = '22023';
  end if;
  update public.kartlar set durum = p_eski_kart_durumu, pasif_tarihi = now(), pasif_aciklamasi = 'Yeni kart atandı'
   where kullanici_id = p_kullanici_id and durum = 'aktif'
  returning kart_id into v_eski;
  insert into public.kartlar (kart_uid, kullanici_id) values (upper(btrim(p_kart_uid)), p_kullanici_id)
  returning kart_id into v_yeni;
  perform public.denetim_kaydi_ekle('kart_atandi', 'kartlar', v_yeni,
    jsonb_build_object('kullanici_id', p_kullanici_id, 'eski_kart_id', v_eski, 'eski_kart_durumu', p_eski_kart_durumu));
  return v_yeni;
end;
$$;

create or replace function public.kart_pasiflestir(p_kart_id uuid, p_durum public.kart_durumu, p_aciklama text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  if p_durum = 'aktif' then
    raise exception 'Pasif bir durum seçilmelidir.' using errcode = '22023';
  end if;
  update public.kartlar set durum = p_durum, pasif_tarihi = now(), pasif_aciklamasi = p_aciklama
   where kart_id = p_kart_id and durum = 'aktif';
  if not found then
    raise exception 'Aktif kart bulunamadı.' using errcode = '22023';
  end if;
  perform public.denetim_kaydi_ekle('kart_pasiflestirildi', 'kartlar', p_kart_id, jsonb_build_object('durum', p_durum, 'aciklama', p_aciklama));
end;
$$;

-- Tek kalıcı plaka: kullanıcının aracı varsa güncellenir, yoksa eklenir.
create or replace function public.arac_kaydet(p_kullanici_id uuid, p_plaka text, p_marka_model text default null, p_renk text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_id uuid;
  v_eski text;
begin
  select arac_id, plaka into v_id, v_eski from public.araclar where kullanici_id = p_kullanici_id;
  if v_id is null then
    insert into public.araclar (kullanici_id, plaka, marka_model, renk)
    values (p_kullanici_id, public.plaka_normalize(p_plaka), p_marka_model, p_renk) returning arac_id into v_id;
  else
    update public.araclar set plaka = public.plaka_normalize(p_plaka), marka_model = p_marka_model, renk = p_renk where arac_id = v_id;
  end if;
  perform public.denetim_kaydi_ekle('arac_kaydedildi', 'araclar', v_id,
    jsonb_build_object('kullanici_id', p_kullanici_id, 'eski_plaka', v_eski, 'yeni_plaka', public.plaka_normalize(p_plaka)));
  return v_id;
end;
$$;

create or replace function public.arac_izni_ver(p_arac_id uuid, p_baslangic timestamptz, p_bitis timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_id uuid;
begin
  begin
    insert into public.arac_izinleri (arac_id, baslangic_zamani, bitis_zamani, olusturan_yonetici_id)
    values (p_arac_id, p_baslangic, p_bitis, v_admin) returning arac_izni_id into v_id;
  exception when exclusion_violation then
    raise exception 'Bu araç için seçilen aralıkla çakışan aktif bir izin var.' using errcode = '23P01';
  end;
  perform public.denetim_kaydi_ekle('arac_izni_verildi', 'arac_izinleri', v_id,
    jsonb_build_object('arac_id', p_arac_id, 'baslangic', p_baslangic, 'bitis', p_bitis));
  return v_id;
end;
$$;

create or replace function public.arac_izni_iptal(p_arac_izni_id uuid, p_neden text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  if length(btrim(coalesce(p_neden, ''))) < 3 then
    raise exception 'İptal nedeni yazılmalıdır.' using errcode = '23514';
  end if;
  update public.arac_izinleri set iptal_zamani = now(), iptal_nedeni = btrim(p_neden)
   where arac_izni_id = p_arac_izni_id and iptal_zamani is null;
  if not found then
    raise exception 'Aktif izin bulunamadı.' using errcode = '22023';
  end if;
  perform public.denetim_kaydi_ekle('arac_izni_iptal_edildi', 'arac_izinleri', p_arac_izni_id, jsonb_build_object('neden', p_neden));
end;
$$;

-- Kullanıcıyı pasife alma: kart iptali, araç izinlerinin sonlandırılması,
-- oturumların geçersiz kılınması. Tarihsel kayıtlar korunur.
create or replace function public.kullanici_pasiflestir_ic(p_kullanici_id uuid, p_aciklama text, p_islem_yapan uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kart_sayisi int;
  v_izin_sayisi int;
begin
  update public.kullanicilar set aktif = false, pasif_tarihi = now() where kullanici_id = p_kullanici_id and aktif;
  if not found then
    raise exception 'Aktif kullanıcı bulunamadı.' using errcode = '22023';
  end if;
  update public.kartlar set durum = 'iptal', pasif_tarihi = now(), pasif_aciklamasi = 'Kullanıcı pasife alındı'
   where kullanici_id = p_kullanici_id and durum = 'aktif';
  get diagnostics v_kart_sayisi = row_count;
  update public.arac_izinleri i set iptal_zamani = now(), iptal_nedeni = 'Kullanıcı pasife alındı'
   from public.araclar a
   where a.arac_id = i.arac_id and a.kullanici_id = p_kullanici_id and i.iptal_zamani is null and i.bitis_zamani > now();
  get diagnostics v_izin_sayisi = row_count;
  update public.panel_oturumlari set kapanis_zamani = now(), kapanis_nedeni = 'pasif_kullanici'
   where kullanici_id = p_kullanici_id and kapanis_zamani is null;
  delete from auth.sessions where user_id = p_kullanici_id;  -- yenileme belirteçleri de geçersizleşir
  update public.qr_kodlari set son_gecerlilik = now() where kullanici_id = p_kullanici_id and kullanim_zamani is null and son_gecerlilik > now();
  perform public.denetim_kaydi_ekle('kullanici_pasiflestirildi', 'kullanicilar', p_kullanici_id,
    jsonb_build_object('aciklama', p_aciklama, 'iptal_edilen_kart', v_kart_sayisi, 'sonlandirilan_arac_izni', v_izin_sayisi), p_islem_yapan);
end;
$$;

create or replace function public.kullanici_pasiflestir(p_kullanici_id uuid, p_aciklama text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  if p_kullanici_id = v_admin then
    raise exception 'Kendi hesabınızı pasife alamazsınız.' using errcode = '22023';
  end if;
  perform public.kullanici_pasiflestir_ic(p_kullanici_id, p_aciklama, v_admin);
end;
$$;

create or replace function public.calisma_saati_guncelle(p_gun smallint, p_acilis time, p_kapanis time, p_acik boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_eski public.calisma_saatleri;
begin
  select * into v_eski from public.calisma_saatleri where gun = p_gun;
  if not found then
    raise exception 'Geçersiz gün.' using errcode = '22023';
  end if;
  update public.calisma_saatleri set acilis_saati = p_acilis, kapanis_saati = p_kapanis, acik = p_acik, guncelleyen_kullanici_id = v_admin
   where gun = p_gun;
  perform public.denetim_kaydi_ekle('calisma_saati_guncellendi', 'calisma_saatleri', null,
    jsonb_build_object('gun', p_gun, 'eski', jsonb_build_object('acilis', v_eski.acilis_saati, 'kapanis', v_eski.kapanis_saati, 'acik', v_eski.acik),
                       'yeni', jsonb_build_object('acilis', p_acilis, 'kapanis', p_kapanis, 'acik', p_acik)));
end;
$$;

create or replace function public.qr_rol_ayari_guncelle(p_kullanici_turu public.kullanici_turu, p_qr_aktif boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  update public.qr_rol_ayarlari set qr_aktif = p_qr_aktif, guncelleyen_kullanici_id = v_admin where kullanici_turu = p_kullanici_turu;
  perform public.denetim_kaydi_ekle('qr_rol_ayari_guncellendi', 'qr_rol_ayarlari', null,
    jsonb_build_object('kullanici_turu', p_kullanici_turu, 'qr_aktif', p_qr_aktif));
end;
$$;

create or replace function public.bariyer_guncelle(p_bariyer_id uuid, p_islev public.bariyer_islevi, p_aciklama text, p_aktif boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  update public.arac_bariyerleri set islev = p_islev, aciklama = p_aciklama, aktif = p_aktif where bariyer_id = p_bariyer_id;
  if not found then
    raise exception 'Bariyer bulunamadı.' using errcode = '22023';
  end if;
  perform public.denetim_kaydi_ekle('bariyer_guncellendi', 'arac_bariyerleri', p_bariyer_id,
    jsonb_build_object('islev', p_islev, 'aciklama', p_aciklama, 'aktif', p_aktif));
end;
$$;

-- Terminal eşleştirme kodu üretir (10 dk geçerli, tek kullanımlık). Düz kod
-- yalnızca bu yanıtta döner; veritabanında özeti tutulur.
create or replace function public.terminal_eslestirme_kodu_olustur(p_terminal_id uuid, p_cihaz_adi text)
returns table (terminal_cihaz_id uuid, eslestirme_kodu text, son_gecerlilik timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_kod text := upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 10));
  v_id uuid;
  v_son timestamptz := now() + interval '10 minutes';
begin
  insert into public.terminal_cihazlari (terminal_id, cihaz_adi, eslestirme_kodu_ozeti, eslestirme_son_gecerlilik, olusturan_yonetici_id)
  values (p_terminal_id, btrim(p_cihaz_adi), encode(extensions.digest(v_kod, 'sha256'), 'hex'), v_son, v_admin)
  returning terminal_cihazlari.terminal_cihaz_id into v_id;
  perform public.denetim_kaydi_ekle('terminal_eslestirme_kodu_olusturuldu', 'terminal_cihazlari', v_id,
    jsonb_build_object('terminal_id', p_terminal_id, 'cihaz_adi', p_cihaz_adi));
  return query select v_id, v_kod, v_son;
end;
$$;

-- Edge Function (service_role): kulübe tarayıcısı kodu ve açık anahtarını gönderir.
create or replace function public.terminal_cihazi_eslestir_sunucu(p_eslestirme_kodu text, p_acik_anahtar_jwk jsonb)
returns table (terminal_cihaz_id uuid, terminal_kodu text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cihaz public.terminal_cihazlari;
begin
  if p_acik_anahtar_jwk ->> 'kty' <> 'EC' or p_acik_anahtar_jwk ->> 'crv' <> 'P-256' or p_acik_anahtar_jwk ? 'd' then
    raise exception 'Geçersiz açık anahtar.' using errcode = '22023';
  end if;
  update public.terminal_cihazlari c
     set acik_anahtar_jwk = jsonb_build_object('kty', 'EC', 'crv', 'P-256', 'x', p_acik_anahtar_jwk ->> 'x', 'y', p_acik_anahtar_jwk ->> 'y'),
         aktiflestirme_tarihi = now(), eslestirme_kodu_ozeti = null, eslestirme_son_gecerlilik = null
   where c.eslestirme_kodu_ozeti = encode(extensions.digest(upper(btrim(p_eslestirme_kodu)), 'sha256'), 'hex')
     and c.eslestirme_son_gecerlilik > now() and c.iptal_tarihi is null
  returning c.* into v_cihaz;
  if v_cihaz.terminal_cihaz_id is null then
    raise exception 'Eşleştirme kodu geçersiz veya süresi dolmuş.' using errcode = '42501';
  end if;
  perform public.denetim_kaydi_ekle('terminal_cihazi_eslestirildi', 'terminal_cihazlari', v_cihaz.terminal_cihaz_id,
    jsonb_build_object('terminal_id', v_cihaz.terminal_id), v_cihaz.olusturan_yonetici_id);
  return query select v_cihaz.terminal_cihaz_id, t.kod from public.guvenlik_terminalleri t where t.terminal_id = v_cihaz.terminal_id;
end;
$$;

create or replace function public.terminal_cihazi_iptal(p_terminal_cihaz_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
begin
  update public.terminal_cihazlari set iptal_tarihi = now() where terminal_cihaz_id = p_terminal_cihaz_id and iptal_tarihi is null;
  if not found then
    raise exception 'Aktif terminal cihazı bulunamadı.' using errcode = '22023';
  end if;
  update public.panel_oturumlari set kapanis_zamani = now(), kapanis_nedeni = 'cihaz_iptal'
   where terminal_cihaz_id = p_terminal_cihaz_id and kapanis_zamani is null;
  perform public.denetim_kaydi_ekle('terminal_cihazi_iptal_edildi', 'terminal_cihazlari', p_terminal_cihaz_id, '{}'::jsonb);
end;
$$;

-- Denetleyici (simülatör / gelecekteki donanım) anahtarı üretir; düz anahtar bir kez döner.
create or replace function public.denetleyici_anahtari_olustur(p_denetleyici_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.yonetici_gerekli();
  v_anahtar text := 'uss_dk_' || encode(extensions.gen_random_bytes(32), 'hex');
begin
  update public.donanim_denetleyicileri
     set anahtar_ozeti = encode(extensions.digest(v_anahtar, 'sha256'), 'hex'), anahtar_olusturma_tarihi = now()
   where denetleyici_id = p_denetleyici_id;
  if not found then
    raise exception 'Denetleyici bulunamadı.' using errcode = '22023';
  end if;
  perform public.denetim_kaydi_ekle('denetleyici_anahtari_olusturuldu', 'donanim_denetleyicileri', p_denetleyici_id, '{}'::jsonb);
  return v_anahtar;
end;
$$;

-- =====================================================================
-- KULLANICI (mobil) İŞLEMLERİ
-- =====================================================================
create or replace function public.kayip_kart_bildir(p_aciklama text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kart uuid;
  v_id uuid;
begin
  if public.mevcut_kullanici_turu() is null then
    raise exception 'Aktif bir kullanıcı oturumu gerekir.' using errcode = '42501';
  end if;
  update public.kartlar set durum = 'kayip', pasif_tarihi = now(), pasif_aciklamasi = 'Kullanıcı kayıp bildirdi'
   where kullanici_id = auth.uid() and durum = 'aktif'
  returning kart_id into v_kart;
  if v_kart is null then
    raise exception 'Aktif kartınız bulunmuyor.' using errcode = '22023';
  end if;
  insert into public.kayip_kart_bildirimleri (kullanici_id, kart_id, aciklama) values (auth.uid(), v_kart, nullif(btrim(p_aciklama), ''))
  returning bildirim_id into v_id;
  perform public.denetim_kaydi_ekle('kayip_kart_bildirildi', 'kartlar', v_kart, jsonb_build_object('bildirim_id', v_id));
  return v_id;
end;
$$;

-- =====================================================================
-- CİHAZ GEÇİDİ (service_role — Edge Function üzerinden)
-- =====================================================================

-- Denetleyici kimlik doğrulaması: kod + düz anahtar → kampüs girişi.
create or replace function public.denetleyici_dogrula(p_kod text, p_anahtar text)
returns public.kampus_girisi
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_giris public.kampus_girisi;
begin
  update public.donanim_denetleyicileri set son_sinyal_zamani = now()
   where kod = p_kod and aktif and anahtar_ozeti is not null
     and anahtar_ozeti = encode(extensions.digest(coalesce(p_anahtar, ''), 'sha256'), 'hex')
  returning kampus_girisi into v_giris;
  if v_giris is null then
    raise exception 'Denetleyici kimliği doğrulanamadı.' using errcode = '42501';
  end if;
  return v_giris;
end;
$$;

-- Denetleyici sinyali: kapıların bağlantı durumları.
create or replace function public.denetleyici_sinyali(p_kampus_girisi public.kampus_girisi, p_durum public.baglanti_durumu default 'cevrimici')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.turnikeler set baglanti_durumu = p_durum, son_sinyal_zamani = now() where kampus_girisi = p_kampus_girisi;
  update public.arac_bariyerleri set baglanti_durumu = p_durum, son_sinyal_zamani = now() where kampus_girisi = p_kampus_girisi;
end;
$$;

-- Bekleyen kapı komutlarını alır (30 sn'den eski komutlar zaman aşımına düşer).
create or replace function public.kapi_komutlarini_al(p_kampus_girisi public.kampus_girisi)
returns table (komut_id uuid, kapi_kodu text, kapi_turu text, yon public.gecis_yonu, olusturma_zamani timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.kapi_komutlari k set durum = 'zaman_asimi'
   where k.durum = 'bekliyor' and k.olusturma_zamani < now() - interval '30 seconds';
  return query
  with secilen as (
    update public.kapi_komutlari k set durum = 'iletildi', iletilme_zamani = now()
    from (
      select k2.komut_id from public.kapi_komutlari k2
      left join public.turnikeler t on t.turnike_id = k2.turnike_id
      left join public.arac_bariyerleri b on b.bariyer_id = k2.bariyer_id
      where k2.durum = 'bekliyor' and coalesce(t.kampus_girisi, b.kampus_girisi) = p_kampus_girisi
      order by k2.olusturma_zamani
      for update of k2 skip locked
    ) s
    where k.komut_id = s.komut_id
    returning k.komut_id, k.turnike_id, k.bariyer_id, k.yon, k.olusturma_zamani
  )
  select s.komut_id, coalesce(t.kod, b.kod), case when s.turnike_id is not null then 'turnike' else 'bariyer' end, s.yon, s.olusturma_zamani
  from secilen s
  left join public.turnikeler t on t.turnike_id = s.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = s.bariyer_id;
end;
$$;

create or replace function public.kapi_komutu_tamamlandi(p_kampus_girisi public.kampus_girisi, p_komut_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.kapi_komutlari k set durum = 'tamamlandi', tamamlanma_zamani = now()
  from public.kapi_komutlari k2
  left join public.turnikeler t on t.turnike_id = k2.turnike_id
  left join public.arac_bariyerleri b on b.bariyer_id = k2.bariyer_id
  where k.komut_id = p_komut_id and k2.komut_id = k.komut_id and k.durum = 'iletildi'
    and coalesce(t.kampus_girisi, b.kampus_girisi) = p_kampus_girisi;
end;
$$;

-- Çevrimdışı olay aktarımı. Bağlantı kesintisinde kulübedeki yerel/kablolu
-- düğmeyle yapılan açmalar ve (yerel olarak nedeni zorunlu tutulmuş)
-- ziyaretçi girişleri bağlantı gelince aktarılır. Her olayın benzersiz
-- olay_kimligi vardır: tekrar aktarım yeni satır üretmez (idempotent),
-- mevcut satır asla güncellenmez (last-write-wins yok).
-- Olay biçimi (jsonb dizi elemanı):
--   {"olay_kimligi": uuid, "olay_zamani": timestamptz, "kapi_kodu": "K-T1", "yon": "giris",
--    "ziyaretci": {"ad","soyad","kurum_adi","gelis_nedeni","neden_detayi","ziyaret_edilen_kisi","ziyaret_edilen_birim"}?}
create or replace function public.cevrimdisi_olaylari_aktar(p_kampus_girisi public.kampus_girisi, p_olaylar jsonb)
returns table (olay_kimligi uuid, durum text, hata text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb;
  v_olay uuid;
  v_zaman timestamptz;
  v_yon public.gecis_yonu;
  v_turnike uuid;
  v_bariyer uuid;
  v_ziyaretci uuid;
  v_ziyaret uuid;
  z jsonb;
begin
  if jsonb_typeof(p_olaylar) <> 'array' or jsonb_array_length(p_olaylar) > 500 then
    raise exception 'Olaylar en fazla 500 elemanlı bir dizi olmalıdır.' using errcode = '22023';
  end if;
  for o in select * from jsonb_array_elements(p_olaylar) loop
    begin
      v_olay := (o ->> 'olay_kimligi')::uuid;
      v_zaman := (o ->> 'olay_zamani')::timestamptz;
      v_yon := (o ->> 'yon')::public.gecis_yonu;
      if v_olay is null or v_zaman is null or v_yon is null then
        raise exception 'olay_kimligi, olay_zamani ve yon zorunludur.';
      end if;
      if v_zaman > now() + interval '1 minute' then
        raise exception 'Olay zamanı gelecekte olamaz.';
      end if;
      if exists (select 1 from public.erisim_kayitlari e where e.olay_kimligi = v_olay) then
        olay_kimligi := v_olay; durum := 'zaten_aktarildi'; hata := null; return next; continue;
      end if;

      v_turnike := null; v_bariyer := null; v_ziyaret := null;
      select t.turnike_id into v_turnike from public.turnikeler t where t.kod = o ->> 'kapi_kodu' and t.kampus_girisi = p_kampus_girisi;
      if v_turnike is null then
        select b.bariyer_id into v_bariyer from public.arac_bariyerleri b where b.kod = o ->> 'kapi_kodu' and b.kampus_girisi = p_kampus_girisi;
      end if;
      if v_turnike is null and v_bariyer is null then
        raise exception 'Kapı bulunamadı veya bu denetleyiciye ait değil: %', o ->> 'kapi_kodu';
      end if;

      z := o -> 'ziyaretci';
      if z is not null and jsonb_typeof(z) = 'object' then
        if v_yon <> 'giris' then
          raise exception 'Ziyaretçi bilgisi yalnızca giriş olayında gönderilebilir.';
        end if;
        if coalesce(z ->> 'gelis_nedeni', '') = '' or length(btrim(coalesce(z ->> 'neden_detayi', ''))) < 3 then
          raise exception 'Çevrimdışı ziyaretçi girişinde de geliş nedeni ve ek detay zorunludur.';
        end if;
        insert into public.ziyaretciler (ad, soyad, kurum_adi) values (btrim(z ->> 'ad'), btrim(z ->> 'soyad'), nullif(btrim(z ->> 'kurum_adi'), ''))
        returning ziyaretci_id into v_ziyaretci;
        insert into public.ziyaretler (ziyaret_id, ziyaretci_id, gelis_nedeni, neden_detayi, ziyaret_edilen_kisi, ziyaret_edilen_birim, giris_zamani, cevrimdisi_kayit)
        values (v_olay, v_ziyaretci, (z ->> 'gelis_nedeni')::public.gelis_nedeni, btrim(z ->> 'neden_detayi'),
                nullif(btrim(z ->> 'ziyaret_edilen_kisi'), ''), nullif(btrim(z ->> 'ziyaret_edilen_birim'), ''), v_zaman, true)
        returning ziyaret_id into v_ziyaret;
      end if;

      insert into public.erisim_kayitlari (
        olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi,
        turnike_id, bariyer_id, ziyaret_id, manuel_neden, manuel_neden_detayi, cevrimdisi, onceki_ozet, kayit_ozeti
      ) values (
        v_olay, public.aktif_donem_id(), v_zaman, case when v_turnike is not null then 'yaya' else 'arac' end::public.gecis_turu,
        v_yon, 'izin', 'fiziksel_manuel', p_kampus_girisi, v_turnike, v_bariyer, v_ziyaret,
        (z ->> 'gelis_nedeni')::public.gelis_nedeni, nullif(btrim(z ->> 'neden_detayi'), ''), true, '', ''
      );
      olay_kimligi := v_olay; durum := 'aktarildi'; hata := null; return next;
    exception when others then
      olay_kimligi := v_olay; durum := 'hata'; hata := sqlerrm; return next;
    end;
  end loop;
end;
$$;
