-- Rollback: 20261204150000_fn_variant_stock_freshness
DROP FUNCTION IF EXISTS public.fn_variant_stock_freshness(uuid[]);
DROP INDEX IF EXISTS public.idx_spr_variant_stock_synced;
