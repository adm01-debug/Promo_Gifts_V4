-- Rollback: 20261207180000_custom_kits_price_integrity
DROP TRIGGER IF EXISTS trg_custom_kits_price_sum ON public.custom_kits;
DROP FUNCTION IF EXISTS public.fn_custom_kits_assert_price_sum();
