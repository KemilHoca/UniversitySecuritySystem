-- =====================================================================
-- 12 · Demo verileri ve "Demo Verilerini Başlangıç Durumuna Döndür"
-- Tüm veriler sahtedir. E-posta alanı .test (RFC 2606, gerçekte
-- kullanılamayan) alan adındadır. Parolalar docs/demo-hesaplari.md'de.
--
-- Sıfırlama ilkeleri:
--   * Şema, migration, envanter, terminal eşleştirmeleri, denetleyici
--     anahtarları ve proje ayarları SİLİNMEZ.
--   * Erişim / denetim kayıtları değiştirilemez olduğundan silinmez;
--     yeni bir demo dönemi açılır ve arayüzler aktif dönemi gösterir.
--   * Değiştirilemez kayıtların başvurduğu satırlar (ör. demo sırasında
--     eklenmiş bir kartla geçiş yapılmışsa) silinmez, pasife alınır.
-- =====================================================================

create or replace function public.demo_auth_kullanicisi_yaz(p_id uuid, p_eposta text, p_parola text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_eposta,
    extensions.crypt(p_parola, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"],"demo":true}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', ''
  )
  on conflict (id) do update
    set email = excluded.email,
        encrypted_password = excluded.encrypted_password,
        email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
        banned_until = null,
        updated_at = now();

  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (p_id, p_id::text, p_id,
          jsonb_build_object('sub', p_id::text, 'email', p_eposta, 'email_verified', true),
          'email', null, now(), now())
  on conflict (provider_id, provider) do update set identity_data = excluded.identity_data, updated_at = now();
end;
$$;

-- p_sifirlama = true: mevcut demo durumunu temizleyip yeni dönem açar.
create or replace function public.demo_verilerini_yukle(p_sifirlama boolean default false, p_islem_yapan uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_parola constant text := 'Demo.Kampus2026';
  v_kullanicilar uuid[] := array[
    'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003',
    'd0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000006',
    'd0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000009'
  ]::uuid[];
  v_kartlar uuid[] := array[
    'ca000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000003',
    'ca000000-0000-4000-8000-000000000004', 'ca000000-0000-4000-8000-000000000005', 'ca000000-0000-4000-8000-000000000015',
    'ca000000-0000-4000-8000-000000000006', 'ca000000-0000-4000-8000-000000000007', 'ca000000-0000-4000-8000-000000000008',
    'ca000000-0000-4000-8000-000000000009'
  ]::uuid[];
  v_ziyaretciler uuid[] := array['2a000000-0000-4000-8000-000000000001', '2a000000-0000-4000-8000-000000000002', '2a000000-0000-4000-8000-000000000003']::uuid[];
  v_ziyaretler uuid[] := array['2b000000-0000-4000-8000-000000000001', '2b000000-0000-4000-8000-000000000002', '2b000000-0000-4000-8000-000000000003']::uuid[];
  v_araclar uuid[] := array['aa000000-0000-4000-8000-000000000007', 'aa000000-0000-4000-8000-000000000008']::uuid[];
  v_izinler uuid[] := array['ab000000-0000-4000-8000-000000000007', 'ab000000-0000-4000-8000-000000000008']::uuid[];
  v_donem_no int;
  v_dun timestamptz;
  v_bugun timestamptz;
  v_kuzey_terminal uuid := md5('terminal:KUZEY_TERMINAL')::uuid;
  v_guv1 uuid := 'd0000000-0000-4000-8000-000000000002';
  v_kayit uuid;
  r record;
begin
  perform set_config('uss.demo_sifirlama', 'on', true);

  -- ---------------- 0) Sıfırlama: yeni dönem ve demo dışı satırların temizliği
  if p_sifirlama then
    select coalesce(max(donem_no), 0) + 1 into v_donem_no from public.demo_donemleri;
    update public.demo_donemleri set bitis_zamani = now() where bitis_zamani is null;
    insert into public.demo_donemleri (donem_no) values (v_donem_no);

    delete from public.qr_kodlari;
    delete from public.qr_challengeleri;
    update public.kapi_komutlari set durum = 'zaman_asimi' where durum in ('bekliyor', 'iletildi');
    delete from public.kayip_kart_bildirimleri;
    delete from public.arac_izinleri;

    -- Demo sırasında eklenen kullanıcılar: silinmez, pasife alınır ve girişleri engellenir.
    for r in select kullanici_id from public.kullanicilar where kullanici_id <> all (v_kullanicilar) and aktif loop
      perform public.kullanici_pasiflestir_ic(r.kullanici_id, 'Demo sıfırlama', p_islem_yapan);
    end loop;
    update auth.users set banned_until = 'infinity' where id in (select kullanici_id from public.kullanicilar where kullanici_id <> all (v_kullanicilar));

    -- Kartlar: başvurulmayan demo dışı kartlar silinir, başvurulanlar iptal edilir.
    update public.kartlar k set durum = 'iptal', pasif_tarihi = now(), pasif_aciklamasi = 'Demo sıfırlama'
     where k.kart_id <> all (v_kartlar) and k.durum = 'aktif';
    delete from public.kartlar k
     where k.kart_id <> all (v_kartlar)
       and not exists (select 1 from public.erisim_kayitlari e where e.kart_id = k.kart_id);

    -- Ziyaretler / ziyaretçiler
    update public.ziyaretler set cikis_zamani = now() where cikis_zamani is null;
    delete from public.ziyaretler z
     where z.ziyaret_id <> all (v_ziyaretler)
       and not exists (select 1 from public.erisim_kayitlari e where e.ziyaret_id = z.ziyaret_id);
    delete from public.ziyaretciler z
     where z.ziyaretci_id <> all (v_ziyaretciler)
       and not exists (select 1 from public.ziyaretler v where v.ziyaretci_id = z.ziyaretci_id);

    -- Araçlar
    delete from public.araclar a
     where a.arac_id <> all (v_araclar)
       and not exists (select 1 from public.erisim_kayitlari e where e.arac_id = a.arac_id);

    -- Ayarlar ve kapı yapılandırması başlangıç değerlerine
    update public.calisma_saatleri set acilis_saati = '07:00', kapanis_saati = '22:00', acik = true, guncelleyen_kullanici_id = null;
    update public.qr_rol_ayarlari set qr_aktif = (kullanici_turu in ('ogrenci', 'personel')), guncelleyen_kullanici_id = null;
    update public.sistem_ayarlari set panel_hareketsizlik_dakika = 5, supheli_deneme_esigi = 3, supheli_deneme_penceresi_saniye = 20, qr_gecerlilik_saniye = 30;
    update public.arac_bariyerleri set islev = 'bilinmiyor', aciklama = 'İşlevi yönetici tarafından doğrulanmalıdır.', aktif = true;
    update public.turnikeler set aktif = true;
    update public.kart_okuyuculari set aktif = true;
    update public.ziyaretci_kartlari set aktif = true;

    -- Demo hesaplarının MFA faktörleri temizlenir (sonraki sunucu yeniden kaydeder).
    delete from auth.mfa_factors where user_id = any (v_kullanicilar);
    -- Diğer oturumlar kapatılır (sıfırlamayı yapan yöneticinin oturumu hariç).
    update public.panel_oturumlari set kapanis_zamani = now(), kapanis_nedeni = 'yeni_oturum'
     where kapanis_zamani is null and auth_oturum_id is distinct from public.jwt_oturum_id();
    delete from auth.sessions where user_id = any (v_kullanicilar) and id is distinct from public.jwt_oturum_id();
  end if;

  -- ---------------- 1) Auth hesapları (parola demo değerine döner)
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[1], 'yonetici@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[2], 'guvenlik1@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[3], 'guvenlik2@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[4], 'ogrenci1@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[5], 'ogrenci2@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[6], 'ogrenci3@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[7], 'akademik1@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[8], 'idari1@demo-kampus.test', c_parola);
  perform public.demo_auth_kullanicisi_yaz(v_kullanicilar[9], 'hizmet1@demo-kampus.test', c_parola);
  -- Pasif demo öğrencisi giriş yapamaz
  update auth.users set banned_until = 'infinity' where id = v_kullanicilar[6];

  -- ---------------- 2) Kullanıcılar ve rol alt tabloları
  insert into public.kullanicilar (kullanici_id, eposta, ad, soyad, kullanici_turu, aktif, pasif_tarihi) values
    (v_kullanicilar[1], 'yonetici@demo-kampus.test', 'Selin', 'Aksoy', 'yonetici', true, null),
    (v_kullanicilar[2], 'guvenlik1@demo-kampus.test', 'Kemal', 'Arslan', 'guvenlik', true, null),
    (v_kullanicilar[3], 'guvenlik2@demo-kampus.test', 'Zeynep', 'Koç', 'guvenlik', true, null),
    (v_kullanicilar[4], 'ogrenci1@demo-kampus.test', 'Ayşe', 'Demir', 'ogrenci', true, null),
    (v_kullanicilar[5], 'ogrenci2@demo-kampus.test', 'Mehmet', 'Kaya', 'ogrenci', true, null),
    (v_kullanicilar[6], 'ogrenci3@demo-kampus.test', 'Can', 'Öztürk', 'ogrenci', false, now()),
    (v_kullanicilar[7], 'akademik1@demo-kampus.test', 'Elif', 'Şahin', 'personel', true, null),
    (v_kullanicilar[8], 'idari1@demo-kampus.test', 'Murat', 'Yıldız', 'personel', true, null),
    (v_kullanicilar[9], 'hizmet1@demo-kampus.test', 'Hatice', 'Çelik', 'personel', true, null)
  on conflict (kullanici_id) do update
    set eposta = excluded.eposta, ad = excluded.ad, soyad = excluded.soyad, aktif = excluded.aktif, pasif_tarihi = excluded.pasif_tarihi;

  insert into public.yoneticiler (kullanici_id, sicil_no, unvan) values (v_kullanicilar[1], 'YNT-001', 'Güvenlik Birimi Yöneticisi')
  on conflict (kullanici_id) do update set sicil_no = excluded.sicil_no, unvan = excluded.unvan;
  insert into public.guvenlikler (kullanici_id, sicil_no) values (v_kullanicilar[2], 'GVN-001'), (v_kullanicilar[3], 'GVN-002')
  on conflict (kullanici_id) do update set sicil_no = excluded.sicil_no;
  insert into public.ogrenciler (kullanici_id, ogrenci_no, fakulte, bolum, sinif) values
    (v_kullanicilar[4], '2024100001', 'Mühendislik Fakültesi', 'Bilgisayar Mühendisliği', 3),
    (v_kullanicilar[5], '2023100002', 'İktisadi ve İdari Bilimler Fakültesi', 'İşletme', 2),
    (v_kullanicilar[6], '2021100003', 'Sağlık Bilimleri Fakültesi', 'Hemşirelik', 4)
  on conflict (kullanici_id) do update set ogrenci_no = excluded.ogrenci_no, fakulte = excluded.fakulte, bolum = excluded.bolum, sinif = excluded.sinif;
  insert into public.personeller (kullanici_id, personel_no, personel_turu, birim_adi, unvan) values
    (v_kullanicilar[7], 'AKD-0101', 'akademik', 'Bilgisayar Mühendisliği Bölümü', 'Dr. Öğr. Üyesi'),
    (v_kullanicilar[8], 'IDR-0201', 'idari', 'Öğrenci İşleri Daire Başkanlığı', 'Memur'),
    (v_kullanicilar[9], 'HZM-0301', 'hizmet', 'Destek Hizmetleri', null)
  on conflict (kullanici_id) do update set personel_no = excluded.personel_no, personel_turu = excluded.personel_turu, birim_adi = excluded.birim_adi, unvan = excluded.unvan;

  -- ---------------- 3) Kartlar (önce pasifler, sonra aktifler: tek aktif kart kuralı)
  insert into public.kartlar (kart_id, kart_uid, kullanici_id, durum, pasif_tarihi, pasif_aciklamasi) values
    (v_kartlar[5], 'B0000005', v_kullanicilar[5], 'kayip', now() - interval '10 days', 'Kayıp bildirildi (demo)'),
    (v_kartlar[7], 'B0000006', v_kullanicilar[6], 'iptal', now() - interval '30 days', 'Kullanıcı pasife alındı (demo)')
  on conflict (kart_id) do update set durum = excluded.durum, pasif_tarihi = excluded.pasif_tarihi, pasif_aciklamasi = excluded.pasif_aciklamasi;

  insert into public.kartlar (kart_id, kart_uid, kullanici_id, durum, pasif_tarihi, pasif_aciklamasi) values
    (v_kartlar[1], 'A0000001', v_kullanicilar[1], 'aktif', null, null),
    (v_kartlar[2], 'A0000002', v_kullanicilar[2], 'aktif', null, null),
    (v_kartlar[3], 'A0000003', v_kullanicilar[3], 'aktif', null, null),
    (v_kartlar[4], 'B0000004', v_kullanicilar[4], 'aktif', null, null),
    (v_kartlar[6], 'B0000015', v_kullanicilar[5], 'aktif', null, null),
    (v_kartlar[8], 'C0000007', v_kullanicilar[7], 'aktif', null, null),
    (v_kartlar[9], 'C0000008', v_kullanicilar[8], 'aktif', null, null),
    (v_kartlar[10], 'C0000009', v_kullanicilar[9], 'aktif', null, null)
  on conflict (kart_id) do update set durum = 'aktif', pasif_tarihi = null, pasif_aciklamasi = null;

  -- Geçici ziyaretçi kartları
  insert into public.ziyaretci_kartlari (ziyaretci_karti_id, kart_uid, etiket, kampus_girisi) values
    (md5('zk:ZK-K-01')::uuid, 'E0000101', 'ZK-K-01', 'kuzey'),
    (md5('zk:ZK-K-02')::uuid, 'E0000102', 'ZK-K-02', 'kuzey'),
    (md5('zk:ZK-K-03')::uuid, 'E0000103', 'ZK-K-03', 'kuzey'),
    (md5('zk:ZK-G-01')::uuid, 'E0000201', 'ZK-G-01', 'guney'),
    (md5('zk:ZK-G-02')::uuid, 'E0000202', 'ZK-G-02', 'guney')
  on conflict (ziyaretci_karti_id) do update set aktif = true;

  -- ---------------- 4) Araçlar ve izinler (tek kalıcı plaka)
  insert into public.araclar (arac_id, kullanici_id, plaka, marka_model, renk) values
    (v_araclar[1], v_kullanicilar[7], '35ABC123', 'Demo Sedan', 'Gri'),
    (v_araclar[2], v_kullanicilar[8], '35DEF456', 'Demo Hatchback', 'Beyaz')
  on conflict (arac_id) do update set kullanici_id = excluded.kullanici_id, plaka = excluded.plaka, marka_model = excluded.marka_model, renk = excluded.renk;

  insert into public.arac_izinleri (arac_izni_id, arac_id, baslangic_zamani, bitis_zamani, olusturan_yonetici_id) values
    (v_izinler[1], v_araclar[1], date_trunc('month', now()) - interval '1 month', date_trunc('month', now()) + interval '6 months', v_kullanicilar[1]),
    (v_izinler[2], v_araclar[2], date_trunc('month', now()) - interval '6 months', date_trunc('month', now()) - interval '1 month', v_kullanicilar[1])
  on conflict (arac_izni_id) do nothing;

  -- ---------------- 5) Ziyaretçiler (kişisel veriler sahte)
  insert into public.ziyaretciler (ziyaretci_id, ad, soyad, telefon, tc_kimlik_no, kurum_adi, tekrarlayan, olusturan_kullanici_id) values
    (v_ziyaretciler[1], 'Ahmet', 'Yılmaz', '+90 555 000 0001', null, 'Demo Bilişim A.Ş.', true, v_guv1),
    (v_ziyaretciler[2], 'Fatma', 'Aydın', '+90 555 000 0002', '12345678901', null, false, v_guv1),
    (v_ziyaretciler[3], 'Ali', 'Veli', null, null, 'Demo Kargo', true, v_guv1)
  on conflict (ziyaretci_id) do update set ad = excluded.ad, soyad = excluded.soyad, telefon = excluded.telefon,
    tc_kimlik_no = excluded.tc_kimlik_no, kurum_adi = excluded.kurum_adi, tekrarlayan = excluded.tekrarlayan;

  -- ---------------- 6) Örnek geçişler (aktif dönemde). Kararlar gerçek motorla üretilir.
  -- İlk kurulumda veya sıfırlamada yalnızca dönem boşsa üretilir.
  if not exists (select 1 from public.erisim_kayitlari where donem_id = public.aktif_donem_id()) then
    v_bugun := public.bugun_baslangic();
    v_dun := v_bugun - interval '1 day';

    -- Yaya: başarılı giriş/çıkış
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', 'B0000004', v_dun + interval '8 hours 12 minutes');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T2-DIS', 'C0000007', v_dun + interval '8 hours 40 minutes');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T1-DIS', 'C0000009', v_dun + interval '7 hours 5 minutes');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T3-IC', 'B0000004', v_dun + interval '16 hours 30 minutes');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T4-IC', 'C0000009', v_dun + interval '15 hours 2 minutes');
    -- Kayıp (pasif) kart reddi
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T3-DIS', 'B0000005', v_dun + interval '9 hours 3 minutes');
    -- Pasif kullanıcının iptal kartı
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T2-DIS', 'B0000006', v_dun + interval '10 hours 15 minutes');
    -- Kapalı saatte giriş reddi ve kapalı saatte serbest çıkış
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-DIS', 'B0000015', v_dun + interval '22 hours 40 minutes');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T1-IC', 'B0000004', v_dun + interval '22 hours 45 minutes');
    -- Şüpheli: bilinmeyen kart 20 sn içinde 3 kez (uyarı üretir)
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T4-DIS', 'FFFF0001', v_dun + interval '13 hours');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T4-DIS', 'FFFF0001', v_dun + interval '13 hours 6 seconds');
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T4-DIS', 'FFFF0001', v_dun + interval '13 hours 12 seconds');

    -- Araç: izinli giriş/çıkış, süresi dolmuş izin, kayıtsız plaka
    perform public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:K-B1')::uuid, '35 ABC 123', 'giris', 'manuel', null, null, v_dun + interval '8 hours 35 minutes', v_guv1, v_kuzey_terminal);
    perform public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:K-B2')::uuid, '35ABC123', 'cikis', 'manuel', null, null, v_dun + interval '17 hours 50 minutes', v_guv1, v_kuzey_terminal);
    perform public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:K-B1')::uuid, '35 DEF 456', 'giris', 'manuel', null, null, v_dun + interval '9 hours 10 minutes', v_guv1, v_kuzey_terminal);
    perform public.plaka_degerlendir_ic(gen_random_uuid(), md5('bariyer:G-B1')::uuid, '34XYZ999', 'giris', 'otomatik', 87.5, 'DEMO-ANPR', v_dun + interval '11 hours 20 minutes', null, null);

    -- Ziyaretler: dün kapanmış iki ziyaret, bugün açık bir ziyaret (tekrar gelen ziyaretçi)
    insert into public.ziyaretler (ziyaret_id, ziyaretci_id, gelis_nedeni, neden_detayi, ziyaret_edilen_kisi, ziyaret_edilen_birim,
                                   ziyaretci_karti_id, giris_zamani, giris_terminal_id, giris_guvenlik_id, cikis_zamani, cikis_terminal_id, cikis_guvenlik_id)
    values
      (v_ziyaretler[1], v_ziyaretciler[1], 'gorevli_teknik', 'Sunucu odası bakım çalışması', 'Dr. Elif Şahin', 'Bilgi İşlem',
       md5('zk:ZK-K-01')::uuid, v_dun + interval '10 hours', v_kuzey_terminal, v_guv1, v_dun + interval '12 hours 30 minutes', v_kuzey_terminal, v_guv1),
      (v_ziyaretler[2], v_ziyaretciler[2], 'ziyaret', 'Öğrenci velisi görüşmesi', null, 'Öğrenci İşleri',
       null, v_dun + interval '14 hours', v_kuzey_terminal, v_guv1, v_dun + interval '15 hours', v_kuzey_terminal, v_guv1),
      (v_ziyaretler[3], v_ziyaretciler[1], 'gorevli_teknik', 'Ağ cihazı değişimi (ikinci ziyaret)', 'Dr. Elif Şahin', 'Bilgi İşlem',
       md5('zk:ZK-K-02')::uuid, least(now(), v_bugun + interval '9 hours'), v_kuzey_terminal, v_guv1, null, null, null)
    on conflict (ziyaret_id) do update set cikis_zamani = excluded.cikis_zamani, giris_zamani = excluded.giris_zamani,
      ziyaretci_karti_id = excluded.ziyaretci_karti_id, cikis_terminal_id = excluded.cikis_terminal_id, cikis_guvenlik_id = excluded.cikis_guvenlik_id;

    for r in select z.ziyaret_id, z.giris_zamani, z.cikis_zamani, z.gelis_nedeni, z.neden_detayi, z.ziyaretci_karti_id
             from public.ziyaretler z where z.ziyaret_id = any (v_ziyaretler) loop
      insert into public.erisim_kayitlari (olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi, turnike_id,
        ziyaretci_karti_id, ziyaret_id, islem_yapan_guvenlik_id, terminal_id, manuel_neden, manuel_neden_detayi, onceki_ozet, kayit_ozeti)
      values (gen_random_uuid(), public.aktif_donem_id(), r.giris_zamani, 'yaya', 'giris', 'izin', 'manuel', 'kuzey', md5('turnike:K-T1')::uuid,
        r.ziyaretci_karti_id, r.ziyaret_id, v_guv1, v_kuzey_terminal, r.gelis_nedeni, r.neden_detayi, '', '');
      if r.cikis_zamani is not null then
        insert into public.erisim_kayitlari (olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi, turnike_id,
          ziyaretci_karti_id, ziyaret_id, islem_yapan_guvenlik_id, terminal_id, onceki_ozet, kayit_ozeti)
        values (gen_random_uuid(), public.aktif_donem_id(), r.cikis_zamani, 'yaya', 'cikis', 'izin', 'manuel', 'kuzey', md5('turnike:K-T1')::uuid,
          r.ziyaretci_karti_id, r.ziyaret_id, v_guv1, v_kuzey_terminal, '', '');
      end if;
    end loop;

    -- Güvenlik görevlisinin istisnai manuel açması (teslimat, bariyer)
    insert into public.erisim_kayitlari (olay_kimligi, donem_id, olay_zamani, gecis_turu, yon, sonuc, kaynak, kampus_girisi, bariyer_id,
      plaka_snapshot, islem_yapan_guvenlik_id, terminal_id, manuel_neden, manuel_neden_detayi, istisna, onceki_ozet, kayit_ozeti)
    values (gen_random_uuid(), public.aktif_donem_id(), v_dun + interval '11 hours 45 minutes', 'arac', 'giris', 'izin', 'manuel', 'kuzey',
      md5('bariyer:K-B3')::uuid, '35KRG001', v_guv1, v_kuzey_terminal, 'teslimat', 'Kantin malzeme teslimatı', true, '', '');

    -- Bugün: birkaç geçiş (şimdiden önceki saatlerde)
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'kuzey', 'K-T2-DIS', 'B0000004', least(now(), v_bugun + interval '8 hours 5 minutes'));
    perform public.kart_okutma_degerlendir(gen_random_uuid(), 'guney', 'G-T1-DIS', 'A0000099', least(now(), v_bugun + interval '8 hours 20 minutes'));
  end if;

  -- ---------------- 7) QR demo örnekleri: süresi dolmuş ve kullanılmış belirteçler
  -- (Geçerli QR'ler mobil uygulamada canlı üretilir; 30 sn geçerlidir.)
  insert into public.qr_kodlari (kullanici_id, belirtec_ozeti, olusturma_zamani, son_gecerlilik, kullanim_zamani, kullanan_okuyucu_id) values
    (v_kullanicilar[4], encode(extensions.digest('DEMO-SURESI-DOLMUS', 'sha256'), 'hex'), now() - interval '1 hour', now() - interval '59 minutes', null, null),
    (v_kullanicilar[4], encode(extensions.digest('DEMO-KULLANILMIS', 'sha256'), 'hex'), now() - interval '2 hours', now() - interval '119 minutes',
     now() - interval '2 hours' + interval '5 seconds', md5('okuyucu:K-T1-DIS')::uuid)
  on conflict (belirtec_ozeti) do nothing;

  perform public.denetim_kaydi_ekle(case when p_sifirlama then 'demo_verileri_sifirlandi' else 'demo_verileri_yuklendi' end,
    'demo_donemleri', public.aktif_donem_id(), jsonb_build_object('donem_id', public.aktif_donem_id()), p_islem_yapan);

  return jsonb_build_object('donem_id', public.aktif_donem_id(), 'sifirlama', p_sifirlama);
end;
$$;

-- Yönetici RPC'si: açık onay + ortam / proje doğrulaması.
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
  -- Aynı anda iki sıfırlama çalışmasın
  perform pg_advisory_xact_lock(hashtext('demo_sifirlama'));
  return public.demo_verilerini_yukle(true, v_admin);
end;
$$;

revoke execute on function public.demo_auth_kullanicisi_yaz(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.demo_verilerini_yukle(boolean, uuid) from public, anon, authenticated;
revoke execute on function public.demo_verilerini_sifirla(text, text) from public, anon;
grant execute on function public.demo_verilerini_sifirla(text, text) to authenticated;
grant execute on function public.demo_auth_kullanicisi_yaz(uuid, text, text), public.demo_verilerini_yukle(boolean, uuid),
  public.demo_verilerini_sifirla(text, text) to service_role;
