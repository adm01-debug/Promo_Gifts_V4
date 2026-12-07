-- Rollback de 20261207031500_perf_spot_prices_indice_e_set_based.sql
-- Restaura a versao anterior (laco por item, sem indice util).
DROP INDEX IF EXISTS public.idx_vss_supplier_sku;

-- A versao anterior da funcao esta em
-- 2026-10-xx (ver git log -S"v_sku := NULLIF(TRIM" -- supabase/migrations).
