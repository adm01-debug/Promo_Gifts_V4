-- Rollback de supabase/migrations/20261207175000_grant_select_views_dimensoes.sql
-- Revoga, na ordem inversa, a leitura concedida ao papel `authenticated`.

BEGIN;

REVOKE SELECT ON public.v_dimensions_source_divergence FROM authenticated;
REVOKE SELECT ON public.v_products_dimensions_audit FROM authenticated;

COMMIT;
