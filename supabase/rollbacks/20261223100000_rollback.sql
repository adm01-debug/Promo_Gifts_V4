-- Rollback de 20261223100000_restaura_v_products_min_price_e_views_site.sql
-- Remove apenas o que esta migration criou; v_products_min_price volta a ficar
-- ausente (estado pré-2026-12-23), como a faxina 20260620160001 o deixou.
DROP VIEW IF EXISTS public.v_site_price_bands;
DROP VIEW IF EXISTS public.v_site_product_techniques;
DROP VIEW IF EXISTS public.v_products_min_price;
