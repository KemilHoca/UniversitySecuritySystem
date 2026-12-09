-- =====================================================================
-- 17 · Fiziksel manuel açma olaylarında "cevrimdisi" bayrağı olayın kendisinden
-- gelir: bağlantı varken basılan fiziksel düğme olayı da aynı yoldan kaydedilir
-- ama çevrimdışı olarak işaretlenmez.
-- =====================================================================

-- Çevrimdışı olay aktarımı. Bağlantı kesintisinde kulübedeki yerel/kablolu
-- düğmeyle yapılan açmalar ve (yerel olarak nedeni zorunlu tutulmuş)
-- ziyaretçi girişleri bağlantı gelince aktarılır. Her olayın benzersiz
-- olay_kimligi vardır: tekrar aktarım yeni satır üretmez (idempotent),
-- mevcut satır asla güncellenmez (last-write-wins yok).
-- Olay biçimi (jsonb dizi elemanı):
--   {"olay_kimligi": uuid, "olay_zamani": timestamptz, "kapi_kodu": "K-T1", "yon": "giris",
--    "cevrimdisi": true|false (varsayılan true: olay bağlantı kesikken oluştu),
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
        (z ->> 'gelis_nedeni')::public.gelis_nedeni, nullif(btrim(z ->> 'neden_detayi'), ''), coalesce((o ->> 'cevrimdisi')::boolean, true), '', ''
      );
      olay_kimligi := v_olay; durum := 'aktarildi'; hata := null; return next;
    exception when others then
      olay_kimligi := v_olay; durum := 'hata'; hata := sqlerrm; return next;
    end;
  end loop;
end;
$$;
