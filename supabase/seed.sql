-- Yerel geliştirme seed'i: demo hesapları ve örnek veriler.
-- Uzak (bulut) demo projesinde proje ref değeri ayrıca ayarlanır (docs/yayinlama.md).
select public.demo_verilerini_yukle(false);
update public.sistem_ayarlari set supabase_proje_ref = coalesce(supabase_proje_ref, 'yerel');
