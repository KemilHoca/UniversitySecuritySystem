-- =====================================================================
-- 11 · RLS politikaları, tablo/fonksiyon yetkileri ve Realtime
-- İlke: anon hiçbir tabloya erişemez. authenticated yalnızca RLS'in izin
-- verdiği satırları OKUYABİLİR; tüm yazmalar security definer RPC'lerle.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tüm tablolarda RLS
-- ---------------------------------------------------------------------
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 2) Tablo yetkileri: önce her şeyi kaldır, sonra yalnızca SELECT ver
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant select on
  public.kullanicilar, public.ogrenciler, public.personeller, public.guvenlikler, public.yoneticiler,
  public.kartlar, public.araclar, public.arac_izinleri,
  public.turnikeler, public.kart_okuyuculari, public.arac_bariyerleri, public.guvenlik_terminalleri, public.terminal_kapi_yetkileri,
  public.ziyaretciler, public.ziyaretler, public.ziyaretci_kartlari,
  public.erisim_kayitlari, public.plaka_okuma_kayitlari, public.denetim_kayitlari, public.supheli_gecis_uyarilari,
  public.panel_oturumlari, public.kapi_komutlari, public.calisma_saatleri, public.qr_rol_ayarlari,
  public.demo_donemleri, public.kayip_kart_bildirimleri
to authenticated;

-- Gizli özet sütunları hariç sütun bazlı okuma
grant select (denetleyici_id, kod, ad, kampus_girisi, anahtar_olusturma_tarihi, aktif, son_sinyal_zamani, olusturma_tarihi)
  on public.donanim_denetleyicileri to authenticated;
grant select (terminal_cihaz_id, terminal_id, cihaz_adi, eslestirme_son_gecerlilik, aktiflestirme_tarihi, iptal_tarihi,
              olusturan_yonetici_id, olusturma_tarihi, son_kullanim_tarihi)
  on public.terminal_cihazlari to authenticated;
grant select (ayar_id, ortam_kodu, saat_dilimi, panel_hareketsizlik_dakika, supheli_deneme_esigi, supheli_deneme_penceresi_saniye,
              qr_gecerlilik_saniye, guncelleme_tarihi)
  on public.sistem_ayarlari to authenticated;

-- Değiştirilemez kayıtlar: service_role dahil hiçbir API rolünde UPDATE/DELETE/TRUNCATE yok.
revoke update, delete, truncate on public.erisim_kayitlari, public.plaka_okuma_kayitlari,
  public.denetim_kayitlari, public.supheli_gecis_uyarilari from service_role;

-- ---------------------------------------------------------------------
-- 3) Fonksiyon yetkileri
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- RLS politikalarında ve istemcide kullanılan yardımcılar
grant execute on function
  public.jwt_oturum_id(), public.mevcut_kullanici_turu(), public.panel_oturumu_gecerli(), public.yonetici_mi(),
  public.aktif_terminal_id(), public.guvenlik_mi(), public.yonetici_veya_guvenlik_mi(), public.aktif_donem_id(),
  public.bugun_baslangic(), public.plaka_normalize(text)
to authenticated;

-- İstemci RPC'leri (her biri kendi içinde rol / oturum / terminal doğrular)
grant execute on function
  public.panel_etkinligi_bildir(), public.panel_oturumunu_kapat(), public.oturum_bilgim(),
  public.kapi_manuel_ac(uuid, uuid, public.gecis_yonu, public.gelis_nedeni, text, uuid, text),
  public.guvenlik_plaka_kontrol(uuid, text, public.gecis_yonu),
  public.ziyaretci_ara(text), public.acik_ziyaretleri_ara(text),
  public.ziyaretci_giris_kaydet(public.gelis_nedeni, text, text, text, uuid, text, text, text, text, text, boolean, uuid, text, uuid, uuid),
  public.ziyaretci_cikis_kaydet(uuid, uuid, uuid),
  public.erisim_kayitlarini_listele(timestamptz, timestamptz, boolean, public.kampus_girisi, text, uuid, integer, bigint),
  public.erisim_kayitlarini_disa_aktar(timestamptz, timestamptz, text, uuid),
  public.kart_ata(uuid, text, public.kart_durumu), public.kart_pasiflestir(uuid, public.kart_durumu, text),
  public.arac_kaydet(uuid, text, text, text), public.arac_izni_ver(uuid, timestamptz, timestamptz), public.arac_izni_iptal(uuid, text),
  public.kullanici_pasiflestir(uuid, text),
  public.calisma_saati_guncelle(smallint, time, time, boolean), public.qr_rol_ayari_guncelle(public.kullanici_turu, boolean),
  public.bariyer_guncelle(uuid, public.bariyer_islevi, text, boolean),
  public.terminal_eslestirme_kodu_olustur(uuid, text), public.terminal_cihazi_iptal(uuid),
  public.denetleyici_anahtari_olustur(uuid),
  public.kayit_zincirini_dogrula(text),
  public.qr_kodu_olustur(), public.qr_challenge_yanitla(text),
  public.kayip_kart_bildir(text)
to authenticated;

-- kayit_zincirini_dogrula yalnızca yöneticiye: sarmalayıcı kontrol
create or replace function public.kayit_zinciri_raporu(p_tablo text)
returns table (sira_no bigint, beklenen_ozet text, kayitli_ozet text, sorun text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.yonetici_gerekli();
  return query select * from public.kayit_zincirini_dogrula(p_tablo);
end;
$$;
revoke execute on function public.kayit_zincirini_dogrula(text) from authenticated;
revoke execute on function public.kayit_zinciri_raporu(text) from public, anon;
grant execute on function public.kayit_zinciri_raporu(text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4) RLS politikaları (yalnızca SELECT; yazma politikası yok = yazma yok)
-- ---------------------------------------------------------------------

-- Kullanıcılar ve rol alt tabloları: kendi satırı veya yönetici
create policy kullanicilar_okuma on public.kullanicilar for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy ogrenciler_okuma on public.ogrenciler for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy personeller_okuma on public.personeller for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy guvenlikler_okuma on public.guvenlikler for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy yoneticiler_okuma on public.yoneticiler for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));

-- Kartlar, araçlar, izinler: sahibi veya yönetici
create policy kartlar_okuma on public.kartlar for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy araclar_okuma on public.araclar for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));
create policy arac_izinleri_okuma on public.arac_izinleri for select to authenticated
  using ((select public.yonetici_mi())
         or exists (select 1 from public.araclar a where a.arac_id = arac_izinleri.arac_id and a.kullanici_id = (select auth.uid())));
create policy kayip_kart_bildirimleri_okuma on public.kayip_kart_bildirimleri for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));

-- Envanter: güvenlik terminali (tüm kampüs) ve yönetici
create policy turnikeler_okuma on public.turnikeler for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy kart_okuyuculari_okuma on public.kart_okuyuculari for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy arac_bariyerleri_okuma on public.arac_bariyerleri for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy guvenlik_terminalleri_okuma on public.guvenlik_terminalleri for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy terminal_kapi_yetkileri_okuma on public.terminal_kapi_yetkileri for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy ziyaretci_kartlari_okuma on public.ziyaretci_kartlari for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy kapi_komutlari_okuma on public.kapi_komutlari for select to authenticated using ((select public.yonetici_veya_guvenlik_mi()));
create policy donanim_denetleyicileri_okuma on public.donanim_denetleyicileri for select to authenticated using ((select public.yonetici_mi()));
create policy terminal_cihazlari_okuma on public.terminal_cihazlari for select to authenticated using ((select public.yonetici_mi()));

-- Ziyaretçi kişisel verileri yalnızca yönetici. Güvenlik görevlisi asgari
-- bilgileri ziyaretci_ara / acik_ziyaretleri_ara RPC'leriyle alır.
create policy ziyaretciler_okuma on public.ziyaretciler for select to authenticated using ((select public.yonetici_mi()));
create policy ziyaretler_okuma on public.ziyaretler for select to authenticated using ((select public.yonetici_mi()));

-- Erişim kayıtları: kendi kayıtları (aktif dönem) · güvenlik: bugün, tüm kampüs · yönetici: tümü
create policy erisim_kayitlari_okuma on public.erisim_kayitlari for select to authenticated
  using (
    (select public.yonetici_mi())
    or (kullanici_id = (select auth.uid()) and donem_id = (select public.aktif_donem_id()))
    or ((select public.guvenlik_mi()) and donem_id = (select public.aktif_donem_id())
        and olay_zamani >= (select public.bugun_baslangic()) and olay_zamani < (select public.bugun_baslangic()) + interval '1 day')
  );
create policy plaka_okuma_kayitlari_okuma on public.plaka_okuma_kayitlari for select to authenticated
  using ((select public.yonetici_mi())
         or ((select public.guvenlik_mi()) and okuma_zamani >= (select public.bugun_baslangic())));
create policy supheli_gecis_uyarilari_okuma on public.supheli_gecis_uyarilari for select to authenticated
  using ((select public.yonetici_mi())
         or ((select public.guvenlik_mi()) and olusturma_zamani >= (select public.bugun_baslangic())));
create policy denetim_kayitlari_okuma on public.denetim_kayitlari for select to authenticated using ((select public.yonetici_mi()));

create policy panel_oturumlari_okuma on public.panel_oturumlari for select to authenticated
  using (kullanici_id = (select auth.uid()) or (select public.yonetici_mi()));

-- Ayarlar: oturum açmış herkes okuyabilir (değiştirme yalnızca RPC ile)
create policy calisma_saatleri_okuma on public.calisma_saatleri for select to authenticated using (true);
create policy qr_rol_ayarlari_okuma on public.qr_rol_ayarlari for select to authenticated using (true);
create policy sistem_ayarlari_okuma on public.sistem_ayarlari for select to authenticated using (true);
create policy demo_donemleri_okuma on public.demo_donemleri for select to authenticated using (true);

-- qr_kodlari, qr_challengeleri: istemciye hiç açık değil (politika yok).

-- ---------------------------------------------------------------------
-- 5) Realtime
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.turnikeler, public.arac_bariyerleri, public.erisim_kayitlari, public.supheli_gecis_uyarilari, public.kapi_komutlari;
  end if;
end;
$$;

-- Özel Broadcast kanalı 'guvenlik:uyarilar': yalnızca geçerli güvenlik
-- terminali oturumu veya yönetici dinleyebilir. İstemci yayın yapamaz.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$
      create policy guvenlik_uyarilari_dinle on realtime.messages for select to authenticated
      using (realtime.topic() = 'guvenlik:uyarilar' and realtime.messages.extension = 'broadcast'
             and (select public.yonetici_veya_guvenlik_mi()))
    $p$;
  end if;
end;
$$;
