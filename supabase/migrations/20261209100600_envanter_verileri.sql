-- =====================================================================
-- 07 · Kampüs fiziksel envanteri (belge §5) — kalıcı başlangıç verisi
-- Kimlikler deterministiktir: md5('<tür>:<kod>')::uuid. Böylece seed,
-- simülatör ve testler aynı kimlikleri kullanır.
--   Kuzey: 4 turnike (8 okuyucu) + 3 bariyer · Güney: 4 turnike (8 okuyucu) + 2 bariyer
-- Bariyer işlevleri belgede verilmediği için 'bilinmiyor' başlar; yönetici
-- panelinden düzenlenir (tahmin edilerek sabitlenmez).
-- =====================================================================

insert into public.donanim_denetleyicileri (denetleyici_id, kod, ad, kampus_girisi) values
  (md5('denetleyici:KUZEY_DENETLEYICI')::uuid, 'KUZEY_DENETLEYICI', 'Kuzey Girişi Kapı Denetleyicisi', 'kuzey'),
  (md5('denetleyici:GUNEY_DENETLEYICI')::uuid, 'GUNEY_DENETLEYICI', 'Güney Girişi Kapı Denetleyicisi', 'guney');

insert into public.turnikeler (turnike_id, kod, kampus_girisi, sira_no)
select md5('turnike:' || kod)::uuid, kod, giris::public.kampus_girisi, sira
from (
  select (case g when 'kuzey' then 'K' else 'G' end) || '-T' || s as kod, g as giris, s as sira
  from unnest(array['kuzey', 'guney']) g, generate_series(1, 4) s
) x;

insert into public.kart_okuyuculari (okuyucu_id, turnike_id, kod, taraf, yon)
select md5('okuyucu:' || t.kod || '-' || upper(o.taraf))::uuid, t.turnike_id, t.kod || '-' || upper(o.taraf),
       o.taraf::public.okuyucu_tarafi, o.yon::public.gecis_yonu
from public.turnikeler t
cross join (values ('dis', 'giris'), ('ic', 'cikis')) o(taraf, yon);

insert into public.arac_bariyerleri (bariyer_id, kod, kampus_girisi, sira_no, islev, aciklama)
select md5('bariyer:' || kod)::uuid, kod, giris::public.kampus_girisi, sira, 'bilinmiyor',
       'İşlevi yönetici tarafından doğrulanmalıdır.'
from (values ('K-B1', 'kuzey', 1), ('K-B2', 'kuzey', 2), ('K-B3', 'kuzey', 3),
             ('G-B1', 'guney', 1), ('G-B2', 'guney', 2)) v(kod, giris, sira);

insert into public.guvenlik_terminalleri (terminal_id, kod, ad, kampus_girisi) values
  (md5('terminal:KUZEY_TERMINAL')::uuid, 'KUZEY_TERMINAL', 'Kuzey Güvenlik Kulübesi', 'kuzey'),
  (md5('terminal:GUNEY_TERMINAL')::uuid, 'GUNEY_TERMINAL', 'Güney Güvenlik Kulübesi', 'guney');

insert into public.terminal_kapi_yetkileri (terminal_id, turnike_id)
select g.terminal_id, t.turnike_id from public.guvenlik_terminalleri g join public.turnikeler t using (kampus_girisi);

insert into public.terminal_kapi_yetkileri (terminal_id, bariyer_id)
select g.terminal_id, b.bariyer_id from public.guvenlik_terminalleri g join public.arac_bariyerleri b using (kampus_girisi);
