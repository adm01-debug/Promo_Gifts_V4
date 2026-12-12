-- Migration: 20261209140003_fn_backfill_eco_links_sem_anon
--
-- Rollback: supabase/rollbacks/20261209140003_rollback.sql
--
-- Por que: fn_backfill_eco_links (SECURITY INVOKER) insere vínculos em product_category_assignments
-- e product_commemorative_dates para produtos com material ecológico. Hoje tem EXECUTE para anon
-- (conferido em produção em 2026-12-09: acl = postgres, service_role, anon, authenticated).
-- A aba "Materiais ecológicos" de /admin/cadastros chama a função só com admin logado, então anon
-- (e PUBLIC) não precisam executar. A função é INVOKER: a escrita continua passando pela RLS do
-- chamador. authenticated e service_role mantêm EXECUTE.

REVOKE ALL ON FUNCTION public.fn_backfill_eco_links() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_backfill_eco_links() FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_backfill_eco_links() TO authenticated, service_role;
