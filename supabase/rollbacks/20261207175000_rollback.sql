-- Rollback de supabase/migrations/20261207175000_grant_select_views_dimensoes.sql
-- Revoga, na ordem inversa, a leitura concedida ao papel `authenticated`.
-- Atencao: revogar SELECT em public.suppliers volta a deixar a politica
-- `suppliers_authenticated_read` sem efeito (estado anterior a migration).

BEGIN;

REVOKE SELECT ON public.v_dimensions_source_divergence FROM authenticated;
REVOKE SELECT ON public.v_products_dimensions_audit FROM authenticated;
REVOKE SELECT ON public.suppliers FROM authenticated;

COMMIT;
