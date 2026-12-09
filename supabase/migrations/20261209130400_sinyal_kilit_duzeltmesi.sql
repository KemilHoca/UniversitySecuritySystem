-- =====================================================================
-- 20 · Düzeltme: denetleyici sinyali kilit beklemez
-- Denetleyiciler ~5 sn'de bir sinyal gönderir. Önceki sürüm girişteki tüm
-- kapı satırlarını her seferinde güncelliyordu; birden fazla kapıya dokunan
-- başka bir işlemle (ör. demo sıfırlama, aynı anda birkaç geçiş) karşılıklı
-- kilitlenme (deadlock) oluşabiliyordu.
-- Yeni davranış:
--   * Yalnızca durumu değişen veya son sinyali 15 sn'den eski satırlar yazılır.
--   * O an başka bir işlemin kilitlediği satır BEKLENMEZ, atlanır
--     (FOR UPDATE SKIP LOCKED). Bir sonraki sinyalde güncellenir.
-- Web panelindeki "sinyal yok" eşiği 30 sn olduğundan bu gecikme görünmez.
-- =====================================================================

create or replace function public.denetleyici_sinyali(p_kampus_girisi public.kampus_girisi, p_durum public.baglanti_durumu default 'cevrimici')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.turnikeler t
     set baglanti_durumu = p_durum, son_sinyal_zamani = now()
   where t.turnike_id in (
     select x.turnike_id from public.turnikeler x
      where x.kampus_girisi = p_kampus_girisi
        and (x.baglanti_durumu is distinct from p_durum or x.son_sinyal_zamani is null or x.son_sinyal_zamani < now() - interval '15 seconds')
      order by x.turnike_id
      for update skip locked
   );
  update public.arac_bariyerleri b
     set baglanti_durumu = p_durum, son_sinyal_zamani = now()
   where b.bariyer_id in (
     select x.bariyer_id from public.arac_bariyerleri x
      where x.kampus_girisi = p_kampus_girisi
        and (x.baglanti_durumu is distinct from p_durum or x.son_sinyal_zamani is null or x.son_sinyal_zamani < now() - interval '15 seconds')
      order by x.bariyer_id
      for update skip locked
   );
end;
$$;

revoke execute on function public.denetleyici_sinyali(public.kampus_girisi, public.baglanti_durumu) from public, anon, authenticated;
grant execute on function public.denetleyici_sinyali(public.kampus_girisi, public.baglanti_durumu) to service_role;
