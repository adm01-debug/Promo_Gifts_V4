-- Rollback de 20261209050002_fn_dev_supplier_pipeline_health.sql
-- Remove só o wrapper; fn_site_pipeline_health e fn_sm_pipeline_health não são tocadas.

DROP FUNCTION IF EXISTS public.fn_dev_supplier_pipeline_health();
