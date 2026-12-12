-- Rollback de supabase/migrations/20261207175000_grant_select_views_dimensoes.sql
-- Revoga, na ordem inversa, a leitura concedida ao papel `authenticated`.
--
-- Nao mexe em public.suppliers: a migration nao concede nada nessa tabela. Os
-- GRANT por coluna de
-- 20261107180000_security_fix_suppliers_authenticated_credential_leak_v2.sql
-- (41 colunas nao-secretas, sem api_credentials) continuam valendo e NAO devem
-- ser revogados aqui — as duas views sao `security_invoker=true` e leem apenas
-- `suppliers.id` e `suppliers.name`.

BEGIN;

REVOKE SELECT ON public.v_dimensions_source_divergence FROM authenticated;
REVOKE SELECT ON public.v_products_dimensions_audit FROM authenticated;

COMMIT;
