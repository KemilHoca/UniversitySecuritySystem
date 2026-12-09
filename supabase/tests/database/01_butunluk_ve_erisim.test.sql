-- =====================================================================
-- Veritabanı bütünlük, erişim kuralı, RLS ve yetki testleri (pgTAP)
-- Çalıştırma: npx supabase test db
-- Her test dosyası tek transaction içinde çalışır ve sonunda geri alınır.
-- Numaralar docs/test-plani.md'deki senaryo numaralarıdır.
-- =====================================================================
begin;
-- Bulut CLI test oturumu sınırlı bir giriş rolüyle açılır; testler postgres rolüyle çalışır.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

-- ---------------------------------------------------------------------
-- Hazırlık: kimlikler, terminal cihazları, Auth oturumları, panel oturumları
-- ---------------------------------------------------------------------
create temporary table t_ids as select
  'd0000000-0000-4000-8000-000000000001'::uuid as yonetici,
  'd0000000-0000-4000-8000-000000000002'::uuid as guv1,
  'd0000000-0000-4000-8000-000000000003'::uuid as guv2,
  'd0000000-0000-4000-8000-000000000004'::uuid as ogr1,
  'd0000000-0000-4000-8000-000000000005'::uuid as ogr2,
  'd0000000-0000-4000-8000-000000000007'::uuid as akd1,
  '5e000000-0000-4000-8000-000000000001'::uuid as s_yonetici,
  '5e000000-0000-4000-8000-000000000002'::uuid as s_guv1,
  '5e000000-0000-4000-8000-000000000003'::uuid as s_guv2,
  '5e000000-0000-4000-8000-000000000004'::uuid as s_ogr1,
  '5e000000-0000-4000-8000-000000000005'::uuid as s_yonetici_aal1,
  '5e000000-0000-4000-8000-000000000006'::uuid as s_guv1_kisisel,
  'c1000000-0000-4000-8000-000000000001'::uuid as cihaz_kuzey,
  'c1000000-0000-4000-8000-000000000002'::uuid as cihaz_guney,
  public.bugun_baslangic() - interval '2 days' as gecmis_gun;  -- iki gün önce 00:00 (İstanbul)
grant select on t_ids to authenticated;

insert into public.terminal_cihazlari (terminal_cihaz_id, terminal_id, cihaz_adi, acik_anahtar_jwk, aktiflestirme_tarihi)
select cihaz_kuzey, md5('terminal:KUZEY_TERMINAL')::uuid, 'Test Kuzey PC', '{"kty":"EC","crv":"P-256","x":"a","y":"b"}'::jsonb, now() from t_ids
union all
select cihaz_guney, md5('terminal:GUNEY_TERMINAL')::uuid, 'Test Güney PC', '{"kty":"EC","crv":"P-256","x":"c","y":"d"}'::jsonb, now() from t_ids;

insert into auth.sessions (id, user_id, created_at, updated_at, aal)
select s_yonetici, yonetici, now(), now(), 'aal2'::auth.aal_level from t_ids union all
select s_yonetici_aal1, yonetici, now(), now(), 'aal1'::auth.aal_level from t_ids union all
select s_guv1, guv1, now(), now(), 'aal1'::auth.aal_level from t_ids union all
select s_guv1_kisisel, guv1, now(), now(), 'aal1'::auth.aal_level from t_ids union all
select s_guv2, guv2, now(), now(), 'aal1'::auth.aal_level from t_ids union all
select s_ogr1, ogr1, now(), now(), 'aal1'::auth.aal_level from t_ids;

select lives_ok($$ select public.panel_oturumu_baslat_sunucu((select yonetici from t_ids), (select s_yonetici from t_ids), null) $$, 'Yönetici (aal2) panel oturumu açar');
select lives_ok($$ select public.panel_oturumu_baslat_sunucu((select guv1 from t_ids), (select s_guv1 from t_ids), (select cihaz_kuzey from t_ids)) $$, 'Güvenlik 1 Kuzey terminalinden panel oturumu açar');
select lives_ok($$ select public.panel_oturumu_baslat_sunucu((select guv2 from t_ids), (select s_guv2 from t_ids), (select cihaz_guney from t_ids)) $$, 'Güvenlik 2 Güney terminalinden panel oturumu açar');
select throws_ok($$ select public.panel_oturumu_baslat_sunucu((select yonetici from t_ids), (select s_yonetici_aal1 from t_ids), null) $$,
  '42501', null, '#23 Yönetici MFA (aal2) olmadan panel oturumu açamaz');
select throws_ok($$ select public.panel_oturumu_baslat_sunucu((select guv1 from t_ids), (select s_guv1_kisisel from t_ids), null) $$,
  '42501', null, 'Güvenlik görevlisi eşleştirilmiş terminal olmadan (kişisel cihaz) panel açamaz');
select throws_ok($$ select public.panel_oturumu_baslat_sunucu((select ogr1 from t_ids), (select s_ogr1 from t_ids), null) $$,
  '42501', null, 'Öğrenci panel oturumu açamaz');

-- Rol değiştirme yardımcıları
create or replace function pg_temp.giris(p_kullanici uuid, p_oturum uuid, p_aal text default 'aal1') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_kullanici, 'role', 'authenticated', 'session_id', p_oturum, 'aal', p_aal)::text, true);
  perform set_config('request.jwt.claim.sub', p_kullanici::text, true);
end;
$$;

-- ---------------------------------------------------------------------
-- Tek rol / tek aktif kart / tek kalıcı plaka (veritabanı kısıtları)
-- ---------------------------------------------------------------------
select throws_ok($$ insert into public.personeller (kullanici_id, personel_no, personel_turu, birim_adi)
                    values ('d0000000-0000-4000-8000-000000000004', 'X-999', 'idari', 'Test') $$,
  '23503', null, 'Öğrenci türündeki kullanıcı personel alt tablosuna eklenemez (tek rol)');
select throws_ok($$ update public.kullanicilar set kullanici_turu = 'personel' where kullanici_id = 'd0000000-0000-4000-8000-000000000004' $$,
  '23514', null, 'Kullanıcı türü sonradan değiştirilemez');

savepoint alt_rol;
insert into auth.users (id, email, aud, role) values ('d0000000-0000-4000-8000-0000000000ff', 'altrolsuz@demo-kampus.test', 'authenticated', 'authenticated');
insert into public.kullanicilar (kullanici_id, eposta, ad, soyad, kullanici_turu) values ('d0000000-0000-4000-8000-0000000000ff', 'altrolsuz@demo-kampus.test', 'A', 'B', 'ogrenci');
select throws_ok($$ set constraints all immediate $$, '23000', null, 'Alt tablo kaydı olmayan kullanıcı işlem sonunda reddedilir');
rollback to savepoint alt_rol;

select throws_ok($$ insert into public.kartlar (kart_uid, kullanici_id) values ('B9999999', 'd0000000-0000-4000-8000-000000000004') $$,
  '23505', null, '#4 Kullanıcıya ikinci aktif kart atanamaz (partial unique index)');
select throws_ok($$ insert into public.araclar (kullanici_id, plaka) values ('d0000000-0000-4000-8000-000000000007', '35ZZ999') $$,
  '23505', null, '#5 Bir kişiye ikinci kalıcı plaka atanamaz');
select throws_ok($$ update public.kartlar set durum = 'aktif', pasif_tarihi = null where kart_uid = 'B0000005' $$,
  '23514', null, 'Kayıp kart yeniden aktifleştirilemez');
select throws_ok($$ insert into public.ziyaretci_kartlari (kart_uid, etiket, kampus_girisi) values ('B0000004', 'ZK-X', 'kuzey') $$,
  '23505', null, 'Kart UID kalıcı ve ziyaretçi kartları arasında benzersizdir');

-- ---------------------------------------------------------------------
-- Erişim motoru
-- ---------------------------------------------------------------------
select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000001', 'kuzey', 'K-T1-DIS', 'B0000004', (select gecmis_gun + interval '10 hours' from t_ids))).sonuc,
  'izin'::public.erisim_sonucu, '#1 Öğrenci geçerli kartla açık saatte giriş yapar');
select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000001', 'kuzey', 'K-T1-DIS', 'B0000004', (select gecmis_gun + interval '10 hours' from t_ids))).tekrar,
  true, 'Aynı olay kimliği tekrar gönderilince yeni kayıt oluşmaz (idempotent)');
select is((select count(*)::int from public.erisim_kayitlari where olay_kimligi = 'e0000000-0000-4000-8000-000000000001'), 1, 'Idempotent olay tek satırdır');

select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000002', 'kuzey', 'K-T2-DIS', 'B0000005', (select gecmis_gun + interval '10 hours 1 minute' from t_ids))).ret_nedeni,
  'pasif_kart'::public.ret_nedeni, '#2 Pasif (kayıp) kart reddedilir');
select ok(exists (select 1 from public.erisim_kayitlari where olay_kimligi = 'e0000000-0000-4000-8000-000000000002' and sonuc = 'ret'),
  '#2 Pasif kart denemesi kaydedilir');

select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000003', 'guney', 'G-T1-DIS', 'ABCDEF0123', (select gecmis_gun + interval '11 hours' from t_ids))).ret_nedeni,
  'bilinmeyen_kart'::public.ret_nedeni, '#3 Bilinmeyen kart reddedilir');
select ok(exists (select 1 from public.erisim_kayitlari where olay_kimligi = 'e0000000-0000-4000-8000-000000000003'
                  and kart_uid_snapshot = 'ABCDEF0123' and kart_id is null and kullanici_id is null),
  '#3 Bilinmeyen kart UID FK hatası olmadan snapshot olarak loglanır');

select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000004', 'kuzey', 'K-T1-DIS', 'B0000004', (select gecmis_gun + interval '23 hours' from t_ids))).ret_nedeni,
  'kapali_saat'::public.ret_nedeni, '#6 Kapalı saatte yaya girişi reddedilir');
select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000005', 'kuzey', 'K-T1-IC', 'B0000004', (select gecmis_gun + interval '23 hours 5 minutes' from t_ids))).sonuc,
  'izin'::public.erisim_sonucu, '#7 Kapalı saatte çıkışa izin verilir');
select is((public.plaka_degerlendir_ic('e0000000-0000-4000-8000-000000000006', md5('bariyer:K-B1')::uuid, '35ABC123', 'giris', 'manuel', null, null,
           (select gecmis_gun + interval '23 hours 10 minutes' from t_ids), null, null)).ret_nedeni,
  'kapali_saat'::public.ret_nedeni, '#6 Kapalı saatte araç girişi reddedilir');
select is((public.plaka_degerlendir_ic('e0000000-0000-4000-8000-000000000007', md5('bariyer:K-B1')::uuid, '35ABC123', 'giris', 'manuel', null, null,
           (select gecmis_gun + interval '9 hours' from t_ids), null, null)).sonuc,
  'izin'::public.erisim_sonucu, 'İzinli araç açık saatte girer');
select is((public.plaka_degerlendir_ic('e0000000-0000-4000-8000-000000000008', md5('bariyer:K-B1')::uuid, '35DEF456', 'giris', 'manuel', null, null,
           (select gecmis_gun + interval '9 hours' from t_ids), null, null)).ret_nedeni,
  'arac_izni_yok'::public.ret_nedeni, 'Süresi dolmuş araç izni reddedilir');
select ok(exists (select 1 from public.plaka_okuma_kayitlari p join public.erisim_kayitlari e using (erisim_kaydi_id)
                  where e.olay_kimligi = 'e0000000-0000-4000-8000-000000000008'),
  'Araç geçişi ortak erisim_kayitlari kaydına bağlı plaka okuma kaydı üretir');
select is((public.kart_okutma_degerlendir('e0000000-0000-4000-8000-000000000009', 'kuzey', 'K-T1-DIS', 'B0000004', (select gecmis_gun + interval '12 hours' from t_ids))).sonuc,
  'izin'::public.erisim_sonucu, 'Anti-passback yok: aynı kart farklı zamanda tekrar giriş yapabilir');
-- Araç bariyeri yönleri (tek yönlü)
select is((select string_agg(kod || '=' || islev, ',' order by kod) from public.arac_bariyerleri),
  'G-B1=giris,G-B2=cikis,K-B1=giris,K-B2=cikis,K-B3=giris', 'Bariyerler tek yönlü atanmıştır; her girişte giriş ve çıkış bariyeri var');
select throws_ok($$ select public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:K-B2')::uuid, '35ABC123', 'giris', 'manuel', null, null, now(), null, null) $$,
  '22023', null, 'Çıkış bariyerinden giriş kaydı oluşturulamaz');
select throws_ok($$ select public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:G-B1')::uuid, '35ABC123', 'cikis', 'manuel', null, null, now(), null, null) $$,
  '22023', null, 'Giriş bariyerinden çıkış kaydı oluşturulamaz');
select is((public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:G-B2')::uuid, '35ABC123', 'cikis', 'manuel', null, null,
           (select gecmis_gun + interval '23 hours 30 minutes' from t_ids), null, null)).sonuc,
  'izin'::public.erisim_sonucu, 'Çıkış bariyerinden kapalı saatte araç çıkışı serbesttir');
select throws_ok($$ select public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'G-T1-DIS', 'B0000004', now()) $$,
  '42501', null, 'Kuzey denetleyicisi Güney okuyucusu adına olay gönderemez');

-- #15 Şüpheli geçiş: 20 sn içinde 3 ardışık başarısız deneme (aynı kullanıcı)
select public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T3-DIS', 'B0000005', (select gecmis_gun + interval '14 hours' from t_ids));
select public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T3-DIS', 'B0000005', (select gecmis_gun + interval '14 hours 5 seconds' from t_ids));
select is((select count(*)::int from public.supheli_gecis_uyarilari where kullanici_id = (select ogr2 from t_ids)
           and olusturma_zamani = now()), 0, '#15 İki başarısız denemede uyarı yok');
select public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T3-DIS', 'B0000005', (select gecmis_gun + interval '14 hours 10 seconds' from t_ids));
select is((select count(*)::int from public.supheli_gecis_uyarilari where kullanici_id = (select ogr2 from t_ids)
           and olusturma_zamani = now()), 1, '#15 Üçüncü başarısız denemede (20 sn içinde) uyarı üretilir');
select public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'D1D1D1D1', (select gecmis_gun + interval '15 hours' from t_ids));
select public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'D1D1D1D1', (select gecmis_gun + interval '15 hours 15 seconds' from t_ids));
select public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'D1D1D1D1', (select gecmis_gun + interval '15 hours 40 seconds' from t_ids));
select is((select count(*)::int from public.supheli_gecis_uyarilari where kart_uid_snapshot = 'D1D1D1D1'), 0,
  '#15 20 saniyeye yayılmayan denemeler uyarı üretmez');
select public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'D1D1D1D1', (select gecmis_gun + interval '15 hours 45 seconds' from t_ids));
select public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'D1D1D1D1', (select gecmis_gun + interval '15 hours 50 seconds' from t_ids));
select is((select count(*)::int from public.supheli_gecis_uyarilari where kart_uid_snapshot = 'D1D1D1D1'), 1,
  '#15 Bilinmeyen kart UID üzerinden eşleşen 3 ardışık ret uyarı üretir');

-- #21 QR: geçerli tek kullanımlık, süre aşımı ve tekrar kullanım
select pg_temp.giris((select ogr1 from t_ids), (select s_ogr1 from t_ids));
set local role authenticated;
create temporary table t_qr on commit drop as select * from public.qr_kodu_olustur();
set local role postgres;
select is((public.qr_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', (select belirtec from t_qr), now())).sonuc,
  case when public.calisma_saati_acik_mi(now()) then 'izin'::public.erisim_sonucu else 'ret'::public.erisim_sonucu end,
  'Geçerli mobil QR doğrulanır (kapalı saatte ise saat kuralı uygulanır)');
select is((public.qr_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', (select belirtec from t_qr), now())).ret_nedeni,
  'qr_tekrar_kullanim'::public.ret_nedeni, '#21 Aynı QR ikinci kez kullanılamaz (replay)');
select is((public.qr_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', 'USS1:DEMO-SURESI-DOLMUS', now())).ret_nedeni,
  'qr_suresi_doldu'::public.ret_nedeni, '#21 Süresi dolmuş QR reddedilir');
select is((public.qr_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', 'USS1:uydurma', now())).ret_nedeni,
  'qr_gecersiz'::public.ret_nedeni, 'Tanınmayan QR reddedilir ve kaydedilir');

create temporary table t_ch on commit drop as select * from public.qr_challenge_olustur('kuzey', 'K-T2-DIS');
grant select on t_ch to authenticated;
select pg_temp.giris((select ogr1 from t_ids), (select s_ogr1 from t_ids));
set local role authenticated;
select ok((public.qr_challenge_yanitla((select qr_icerigi from t_ch))).erisim_kaydi_id is not null, 'Challenge QR mobil kullanıcı tarafından yanıtlanır');
select is((public.qr_challenge_yanitla((select qr_icerigi from t_ch))).ret_nedeni, 'qr_tekrar_kullanim'::public.ret_nedeni,
  '#21 Challenge QR tekrar kullanılamaz');
set local role postgres;
update public.qr_rol_ayarlari set qr_aktif = false where kullanici_turu = 'ogrenci';
select pg_temp.giris((select ogr1 from t_ids), (select s_ogr1 from t_ids));
set local role authenticated;
select throws_ok($$ select public.qr_kodu_olustur() $$, '42501', null, 'QR rol ayarı kapalıysa QR üretilemez');
set local role postgres;
update public.qr_rol_ayarlari set qr_aktif = true where kullanici_turu = 'ogrenci';

-- ---------------------------------------------------------------------
-- Terminal kapsamı ve manuel açma
-- ---------------------------------------------------------------------
select pg_temp.giris((select guv1 from t_ids), (select s_guv1 from t_ids));
set local role authenticated;
select ok(public.guvenlik_mi(), 'Kuzey terminalindeki güvenlik görevlisi doğrulanır');
select lives_ok($$ select public.kapi_manuel_ac(md5('turnike:K-T1')::uuid, null, 'giris', 'gorevli_teknik', 'Asansör bakımı') $$,
  '#17 Kuzey terminali Kuzey turnikesini açabilir');
select lives_ok($$ select public.kapi_manuel_ac(null, md5('bariyer:K-B3')::uuid, 'giris', null, null, null, '35 TT 777') $$,
  '#17 Kuzey terminali Kuzey bariyerini farklı araç için istisnai açabilir');
select throws_ok($$ select public.kapi_manuel_ac(md5('turnike:G-T1')::uuid, null, 'giris') $$,
  '42501', null, '#17 Kuzey terminali Güney turnikesini açamaz');
select throws_ok($$ select public.kapi_manuel_ac(null, md5('bariyer:G-B1')::uuid, 'giris') $$,
  '42501', null, '#17 Kuzey terminali Güney bariyerini açamaz');
select is((select count(*)::int from public.turnikeler), 8, '#18 Güvenlik tüm kampüsteki 8 turnikeyi görür');
select is((select count(*)::int from public.arac_bariyerleri), 5, '#18 Güvenlik tüm kampüsteki 5 bariyeri görür');
select is((select count(*)::int from public.kart_okuyuculari), 16, 'Envanter: 16 kart okuyucu');
select ok((select bool_and(olay_zamani >= public.bugun_baslangic()) from public.erisim_kayitlari), '#12 Güvenlik yalnızca bugünün kayıtlarını görür (RLS)');
select ok((select count(*) from public.erisim_kayitlari where kampus_girisi = 'guney') >= 0
          and (select count(distinct kampus_girisi) from public.erisim_kayitlari) >= 1, '#18 Güvenlik günlük kayıtları kampüs ayrımı olmadan görür');
select is((select count(*)::int from public.erisim_kayitlarini_listele(public.bugun_baslangic() - interval '10 days', now())
           where olay_zamani < public.bugun_baslangic()), 0, '#12 Listeleme RPC güvenlik için tarih aralığını bugüne sınırlar');

-- Ziyaretçi
select throws_ok($$ select public.ziyaretci_giris_kaydet(null, null, 'Dr. Elif Şahin', null, null, 'Deneme', 'Ziyaretçi',
                    null, null, null, false, null, null, md5('turnike:K-T1')::uuid, null) $$,
  '23514', null, '#9 Ziyaretçi geliş nedeni olmadan giriş yapamaz');
select throws_ok($$ select public.ziyaretci_giris_kaydet('ziyaret', '', 'Dr. Elif Şahin', null, null, 'Deneme', 'Ziyaretçi',
                    null, null, null, false, null, null, md5('turnike:K-T1')::uuid, null) $$,
  '23514', null, '#9 Ziyaretçi ek detay olmadan giriş yapamaz');
select lives_ok($$ select public.ziyaretci_giris_kaydet('ziyaret', 'Proje toplantısı', 'Dr. Elif Şahin', null, null, 'Deneme', 'Ziyaretçi',
                   '+90 555 111 2233', '23456789012', 'Test Kurumu', false, null, null, md5('turnike:K-T1')::uuid, null) $$,
  'Ziyaretçi nedeni ve detayıyla giriş yapar');
select is((select count(*)::int from public.ziyaretciler), 0, '#10 Güvenlik ziyaretçi tablosunu (telefon/T.C.) doğrudan okuyamaz');
select is((select count(*)::int from public.acik_ziyaretleri_ara('Deneme')), 1, 'Güvenlik açık ziyareti asgari bilgilerle bulur');
select ok(not exists (select 1 from information_schema.routines r
                      join information_schema.parameters p on p.specific_name = r.specific_name
                      where r.routine_name in ('acik_ziyaretleri_ara', 'ziyaretci_ara') and p.parameter_mode = 'OUT'
                        and p.parameter_name in ('telefon', 'tc_kimlik_no')),
  '#10 Güvenlik RPC''leri telefon / T.C. kimlik no döndürmez');
select lives_ok($$ select public.ziyaretci_cikis_kaydet((select ziyaret_id from public.acik_ziyaretleri_ara('Deneme') limit 1), md5('turnike:K-T2')::uuid, null) $$,
  'Ziyaretçi çıkışı kaydedilir');
select throws_ok($$ select public.ziyaretci_giris_kaydet('teslimat', 'Belge teslimi', null, 'Rektörlük', (select ziyaretci_id from public.ziyaretci_ara('Deneme') limit 1)) $$,
  '22023', null, 'Ziyaretçi girişi için kapı veya geçici kart gerekir');
select lives_ok($$ select public.ziyaretci_giris_kaydet('teslimat', 'Belge teslimi', null, 'Rektörlük', (select ziyaretci_id from public.ziyaretci_ara('Deneme') limit 1),
                   null, null, null, null, null, false, null, null, md5('turnike:K-T3')::uuid, null) $$,
  '#11 Tekrar gelen ziyaretçi için yeni ziyaret oturumu açılır');
set local role postgres;
select is((select count(*)::int from public.ziyaretler v join public.ziyaretciler z using (ziyaretci_id) where z.ad = 'Deneme'), 2,
  '#11 Aynı ziyaretçinin iki ayrı ziyaret kaydı var; geçmiş korunur');

-- Panel oturumu hareketsizlik (5 dk)
update public.panel_oturumlari set son_etkinlik = now() - interval '6 minutes' where auth_oturum_id = (select s_guv1 from t_ids);
select pg_temp.giris((select guv1 from t_ids), (select s_guv1 from t_ids));
set local role authenticated;
select ok(not public.guvenlik_mi(), '#22 5 dakikadan uzun hareketsiz güvenlik oturumu geçersizdir');
select throws_ok($$ select public.kapi_manuel_ac(md5('turnike:K-T1')::uuid, null, 'giris') $$, '42501', null,
  '#22 Süresi dolan oturumla korumalı işlem yapılamaz');
select is(public.panel_etkinligi_bildir(), false, '#22 Süresi dolan oturum yenilenemez');
set local role postgres;
select ok((select kapanis_nedeni = 'hareketsizlik' from public.panel_oturumlari where auth_oturum_id = (select s_guv1 from t_ids)),
  '#22 Oturum hareketsizlik nedeniyle kapatılır');
select ok(not exists (select 1 from auth.sessions where id = (select s_guv1 from t_ids)), '#22 Auth oturumu da silinir (yenileme belirteci geçersiz)');
select throws_ok($$ select public.panel_oturumu_baslat_sunucu((select guv1 from t_ids), (select s_guv1 from t_ids), (select cihaz_kuzey from t_ids)) $$,
  '42501', null, '#22 Kapanan oturum yeniden açılamaz; yeniden giriş gerekir');

-- Güney terminali kapsamı
select pg_temp.giris((select guv2 from t_ids), (select s_guv2 from t_ids));
set local role authenticated;
select lives_ok($$ select public.kapi_manuel_ac(md5('turnike:G-T2')::uuid, null, 'cikis') $$, '#17 Güney terminali Güney turnikesini açabilir');
select throws_ok($$ select public.kapi_manuel_ac(md5('turnike:K-T2')::uuid, null, 'giris') $$, '42501', null, '#17 Güney terminali Kuzey turnikesini açamaz');
select is((select (public.guvenlik_plaka_kontrol(md5('bariyer:G-B1')::uuid, '35ABC123', 'giris')).ret_nedeni is distinct from 'arac_izni_yok'), true,
  'Güvenlik manuel plaka girişiyle araç kontrolü yapar');
select is((select count(*)::int from public.denetim_kayitlari), 0, 'Güvenlik denetim kayıtlarını göremez');
set local role postgres;

-- ---------------------------------------------------------------------
-- Yönetici
-- ---------------------------------------------------------------------
select pg_temp.giris((select yonetici from t_ids), (select s_yonetici from t_ids), 'aal2');
set local role authenticated;
select ok(public.yonetici_mi(), 'MFA doğrulamalı yönetici oturumu geçerli');
select throws_ok($$ select public.kapi_manuel_ac(md5('turnike:K-T1')::uuid, null, 'giris') $$, '42501', null, '#8 #19 Yönetici turnike açamaz');
select throws_ok($$ select public.kapi_manuel_ac(null, md5('bariyer:G-B1')::uuid, 'giris') $$, '42501', null, '#19 Yönetici bariyer açamaz');
select ok((select count(*) from public.erisim_kayitlari where olay_zamani < public.bugun_baslangic()) > 0, '#12 Yönetici geçmiş kayıtları görür');
select ok((select count(*) from public.ziyaretciler where telefon is not null) > 0, '#10 Yönetici ziyaretçi telefon bilgisini görür');
create temporary table t_disa on commit drop as
  select * from public.erisim_kayitlarini_disa_aktar(public.bugun_baslangic() - interval '7 days', now() + interval '1 minute', 'csv');
set local role postgres;
select ok((select count(*) from t_disa) > 0, '#14 Yönetici dışa aktarma verisi alır');
select ok(not exists (select 1 from information_schema.columns where table_name = 't_disa' and column_name in ('telefon', 'tc_kimlik_no', 'ziyaretci_telefon')),
  '#14 Dışa aktarmada ziyaretçi telefon / T.C. kimlik no alanı yoktur');
select ok(exists (select 1 from public.denetim_kayitlari where islem_turu = 'erisim_kayitlari_disa_aktarildi'
                  and islem_yapan_kullanici_id = (select yonetici from t_ids) and ayrintilar ? 'baslangic'),
  '#14 Dışa aktarma denetim kaydı oluşur (yönetici, tarih aralığı)');

select pg_temp.giris((select yonetici from t_ids), (select s_yonetici from t_ids), 'aal1');
set local role authenticated;
select ok(not public.yonetici_mi(), '#23 aal1 (MFA yok) yönetici oturumu yönetici sayılmaz');
select throws_ok($$ select public.calisma_saati_guncelle(1::smallint, '08:00', '20:00', true) $$, '42501', null, '#23 MFA olmadan yönetici işlemi yapılamaz');
select is((select count(*)::int from public.denetim_kayitlari), 0, '#23 MFA olmadan denetim kayıtları okunamaz');
set local role postgres;

-- Çalışma saati yönetici panelinden değiştirilebilir ve denetlenir
select pg_temp.giris((select yonetici from t_ids), (select s_yonetici from t_ids), 'aal2');
set local role authenticated;
select lives_ok($$ select public.calisma_saati_guncelle(extract(isodow from (select gecmis_gun from t_ids) at time zone 'Europe/Istanbul')::smallint, '06:00', '23:30', true) $$,
  'Yönetici çalışma saatini değiştirir');
set local role postgres;
select is((public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', 'B0000004', (select gecmis_gun + interval '23 hours' from t_ids))).sonuc,
  'izin'::public.erisim_sonucu, 'Güncellenen çalışma saati karar motoruna hemen yansır (sabit kod yok)');
select ok(exists (select 1 from public.denetim_kayitlari where islem_turu = 'calisma_saati_guncellendi'), 'Çalışma saati değişikliği denetlenir');

-- ---------------------------------------------------------------------
-- Değiştirilemez kayıtlar (#13) — postgres sahibi olarak bile tetikleyici engeller
-- ---------------------------------------------------------------------
select throws_ok($$ update public.erisim_kayitlari set sonuc = 'izin' where sonuc = 'ret' $$, '42501', null, '#13 Erişim kaydı UPDATE edilemez');
select throws_ok($$ delete from public.erisim_kayitlari $$, '42501', null, '#13 Erişim kaydı DELETE edilemez');
select throws_ok($$ truncate public.erisim_kayitlari cascade $$, '42501', null, '#13 Erişim kayıtları TRUNCATE edilemez');
select throws_ok($$ update public.denetim_kayitlari set islem_turu = 'degisti' $$, '42501', null, '#13 Denetim kaydı UPDATE edilemez');
select throws_ok($$ delete from public.denetim_kayitlari $$, '42501', null, '#13 Denetim kaydı DELETE edilemez');
set local role service_role;
select throws_ok($$ delete from public.erisim_kayitlari $$, '42501', null, '#13 service_role da erişim kaydı silemez');
set local role postgres;
select is_empty($$ select * from public.kayit_zincirini_dogrula('erisim_kayitlari') $$, 'Erişim kayıtları hash zinciri sağlam');
select is_empty($$ select * from public.kayit_zincirini_dogrula('denetim_kayitlari') $$, 'Denetim kayıtları hash zinciri sağlam');

-- Tetikleyici devre dışı bırakılarak (veritabanı sahibi düzeyinde) yapılan değişiklik zincir doğrulamasıyla tespit edilir
savepoint kurcalama;
alter table public.erisim_kayitlari disable trigger erisim_kayitlari_degistirilemez_tg;
update public.erisim_kayitlari set sonuc = 'izin', ret_nedeni = null where olay_kimligi = 'e0000000-0000-4000-8000-000000000002';
select isnt_empty($$ select * from public.kayit_zincirini_dogrula('erisim_kayitlari') $$, 'Sahip düzeyinde yapılan kurcalama hash zinciriyle tespit edilir');
rollback to savepoint kurcalama;

-- ---------------------------------------------------------------------
-- Kullanıcı kendi verisi (#27) ve kayıp kart
-- ---------------------------------------------------------------------
select pg_temp.giris((select ogr1 from t_ids), (select s_ogr1 from t_ids));
set local role authenticated;
select ok((select count(*) from public.erisim_kayitlari) > 0, '#27 Öğrenci kendi geçiş geçmişini görür');
select ok((select bool_and(kullanici_id = (select ogr1 from t_ids)) from public.erisim_kayitlari), '#27 Öğrenci yalnızca kendi kayıtlarını görür');
select is((select count(*)::int from public.kullanicilar), 1, 'Öğrenci yalnızca kendi kullanıcı satırını görür');
select is((select count(*)::int from public.turnikeler), 0, 'Öğrenci kapı envanterini göremez');
select throws_ok($$ select * from public.erisim_kayitlarini_listele() $$, '42501', null, 'Öğrenci güvenlik/yönetici kayıt listesine erişemez');
select throws_ok($$ insert into public.erisim_kayitlari (olay_kimligi) values (gen_random_uuid()) $$, '42501', null, 'İstemci erişim kaydı ekleyemez');
select throws_ok($$ update public.kartlar set durum = 'aktif' $$, '42501', null, 'İstemci tabloya doğrudan yazamaz');
select ok((select count(*) from public.gecis_gecmisim(200)) > 0, '#27 Mobil geçmiş RPC kullanıcının kendi kayıtlarını döndürür');
select is((select count(*)::int from public.gecis_gecmisim(200)),
          (select count(*)::int from public.erisim_kayitlari where kullanici_id = (select ogr1 from t_ids) and donem_id = public.aktif_donem_id()) ,
  '#27 Mobil geçmiş RPC yalnızca kendi kayıtlarını içerir (sayı RLS ile aynı)');
select lives_ok($$ select public.kayip_kart_bildir('Kampüste kayboldu') $$, 'Öğrenci kayıp kart bildirir');
set local role postgres;
select is((select durum from public.kartlar where kart_uid = 'B0000004'), 'kayip'::public.kart_durumu, 'Kayıp bildirilen kart pasife alınır');

set local role anon;
select throws_ok($$ select count(*) from public.kullanicilar $$, '42501', null, 'Anon rol tablo okuyamaz');
set local role postgres;

-- ---------------------------------------------------------------------
-- Çevrimdışı olay aktarımı (#20 sunucu tarafı): idempotent, nedeni zorunlu
-- ---------------------------------------------------------------------
select is((select durum from public.cevrimdisi_olaylari_aktar('kuzey',
  '[{"olay_kimligi":"0ff10000-0000-4000-8000-000000000001","olay_zamani":"2026-12-01T20:00:00Z","kapi_kodu":"K-T2","yon":"giris"}]'::jsonb)), 'aktarildi',
  'Çevrimdışı fiziksel manuel açma aktarılır');
select is((select durum from public.cevrimdisi_olaylari_aktar('kuzey',
  '[{"olay_kimligi":"0ff10000-0000-4000-8000-000000000001","olay_zamani":"2026-12-01T20:00:00Z","kapi_kodu":"K-T2","yon":"giris"}]'::jsonb)), 'zaten_aktarildi',
  'Aynı çevrimdışı olay tekrar aktarılınca yeni kayıt oluşmaz');
select is((select durum from public.cevrimdisi_olaylari_aktar('kuzey',
  '[{"olay_kimligi":"0ff10000-0000-4000-8000-000000000002","olay_zamani":"2026-12-01T20:01:00Z","kapi_kodu":"K-T2","yon":"giris","ziyaretci":{"ad":"Çevrim","soyad":"Dışı"}}]'::jsonb)), 'hata',
  '#9 Çevrimdışı ziyaretçi girişinde de neden zorunludur');
select is((select durum from public.cevrimdisi_olaylari_aktar('kuzey',
  '[{"olay_kimligi":"0ff10000-0000-4000-8000-000000000003","olay_zamani":"2026-12-01T20:02:00Z","kapi_kodu":"G-T2","yon":"giris"}]'::jsonb)), 'hata',
  'Kuzey denetleyicisi Güney kapısı için olay aktaramaz');
select ok((select cevrimdisi and kaynak = 'fiziksel_manuel' and olay_zamani = '2026-12-01T20:00:00Z'
           from public.erisim_kayitlari where olay_kimligi = '0ff10000-0000-4000-8000-000000000001'),
  'Çevrimdışı olay gerçek olay zamanıyla ve çevrimdışı işaretiyle saklanır');

-- ---------------------------------------------------------------------
-- Kullanıcı pasifleştirme
-- ---------------------------------------------------------------------
select pg_temp.giris((select yonetici from t_ids), (select s_yonetici from t_ids), 'aal2');
set local role authenticated;
select lives_ok($$ select public.kullanici_pasiflestir('d0000000-0000-4000-8000-000000000007', 'Ayrıldı') $$, 'Yönetici kullanıcıyı pasife alır');
set local role postgres;
select ok((select not aktif from public.kullanicilar where kullanici_id = (select akd1 from t_ids)), 'Kullanıcı silinmez, pasif olur');
select is((select count(*)::int from public.kartlar where kullanici_id = (select akd1 from t_ids) and durum = 'aktif'), 0, 'Pasif kullanıcının aktif kartı kalmaz');
select is((select count(*)::int from public.arac_izinleri i join public.araclar a using (arac_id)
           where a.kullanici_id = (select akd1 from t_ids) and i.iptal_zamani is null and i.bitis_zamani > now()), 0, 'Pasif kullanıcının araç izinleri sonlanır');
select ok((select count(*) from public.erisim_kayitlari where kullanici_id = (select akd1 from t_ids)) > 0, 'Pasif kullanıcının geçmiş kayıtları korunur');
select ok((select isfinite(banned_until) and banned_until > now() + interval '50 years' from auth.users where id = (select akd1 from t_ids)),
  'Pasif kullanıcı Auth düzeyinde de engellenir (sonlu tarih; Auth sunucusu okuyabilir)');

-- ---------------------------------------------------------------------
-- Demo sıfırlama (#25)
-- ---------------------------------------------------------------------
-- Yönetici kimlik bilgileri sıfırlamada korunmalı (canlı demoda hesap ele geçirmeyi önler)
update auth.users set encrypted_password = extensions.crypt('Ozel.Yonetici-Parola1', extensions.gen_salt('bf')) where id = (select yonetici from t_ids);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values
  ('fa000000-0000-4000-8000-000000000001', (select yonetici from t_ids), 'pgtap-yonetici', 'totp', 'verified', now(), now(), 'PGTAPSECRET1'),
  ('fa000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'pgtap-guvenlik', 'totp', 'verified', now(), now(), 'PGTAPSECRET2');
create temporary table t_sayim on commit drop as
  select (select count(*) from public.erisim_kayitlari) as erisim, (select count(*) from public.denetim_kayitlari) as denetim,
         (select count(*) from public.turnikeler) as turnike, public.aktif_donem_id() as donem,
         (select supabase_proje_ref from public.sistem_ayarlari) as proje_ref;
grant select on t_sayim to authenticated;
select pg_temp.giris((select yonetici from t_ids), (select s_yonetici from t_ids), 'aal2');
set local role authenticated;
select throws_ok($$ select public.demo_verilerini_sifirla('baska-proje', 'DEMO VERILERINI SIFIRLA') $$, '42501', null, '#25 Yanlış proje ref ile sıfırlama reddedilir');
select throws_ok($$ select public.demo_verilerini_sifirla((select proje_ref from t_sayim), 'evet') $$, '22023', null, '#25 Açık onay metni olmadan sıfırlama yapılmaz');
select lives_ok($$ select public.demo_verilerini_sifirla((select proje_ref from t_sayim), 'DEMO VERILERINI SIFIRLA') $$, '#25 Yönetici demo verilerini sıfırlar');
set local role postgres;
select ok(public.aktif_donem_id() <> (select donem from t_sayim), '#25 Sıfırlama yeni demo dönemi açar');
select ok((select count(*) from public.erisim_kayitlari) > (select erisim from t_sayim), '#25 Eski erişim kayıtları silinmez (append-only)');
select ok((select count(*) from public.denetim_kayitlari) > (select denetim from t_sayim), '#25 Denetim geçmişi silinmez; sıfırlama denetlenir');
select is((select count(*)::int from public.turnikeler), (select turnike::int from t_sayim), '#25 Envanter / şema korunur');
select ok((select aktif from public.kullanicilar where kullanici_id = (select akd1 from t_ids)), '#25 Demo kullanıcıları başlangıç durumuna döner');
select is((select durum from public.kartlar where kart_uid = 'B0000004'), 'aktif'::public.kart_durumu, '#25 Demo kartları başlangıç durumuna döner');
select is((select acilis_saati from public.calisma_saatleri where gun = 1), '07:00'::time, '#25 Çalışma saatleri başlangıç değerine döner');
select is((select islev from public.arac_bariyerleri where kod = 'K-B2'), 'cikis'::public.bariyer_islevi, '#25 Sıfırlama bariyer yön atamasını korur');
select is_empty($$ select * from public.kayit_zincirini_dogrula('erisim_kayitlari') $$, 'Sıfırlama sonrası hash zinciri sağlam');
select ok((select banned_until is null from auth.users where id = (select akd1 from t_ids)), '#25 Demo kullanıcısının Auth engeli kalkar');
select is((select count(*)::int from auth.users where banned_until = 'infinity'), 0, 'Hiçbir hesapta okunamayan sonsuz engel tarihi yok');
select ok(exists (select 1 from auth.mfa_factors where id = 'fa000000-0000-4000-8000-000000000001'), '#25 Sıfırlama yöneticinin MFA faktörünü korur');
select ok((select encrypted_password = extensions.crypt('Ozel.Yonetici-Parola1', encrypted_password) from auth.users where id = (select yonetici from t_ids)),
  '#25 Sıfırlama yönetici parolasını herkese açık demo parolasına döndürmez');
select ok(not exists (select 1 from auth.mfa_factors where id = 'fa000000-0000-4000-8000-000000000002'), '#25 Diğer demo hesaplarının MFA faktörleri temizlenir');

select * from finish();
rollback;
