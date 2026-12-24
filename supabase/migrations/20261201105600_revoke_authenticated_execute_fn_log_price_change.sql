-- Migration: 20261201105600_revoke_authenticated_execute_fn_log_price_change
-- Tira o EXECUTE de `authenticated` (e de PUBLIC/anon) da função de trigger
-- `public.fn_log_price_change()`.
--
-- Causa: 20261201000849_price_history_trigger_and_read_access tornou a função
-- SECURITY DEFINER e terminou com
--   GRANT EXECUTE ON FUNCTION public.fn_log_price_change() TO authenticated, service_role;
-- Uma função SECURITY DEFINER executável por `authenticated` é o lint 0029 do
-- Security Advisor; o "Supabase Linter Gate" (scripts/check-lint-0029-drift.mjs)
-- falha em main desde então:
--   ❌ 1 finding(s) 0029 NÃO documentados na allowlist: public.fn_log_price_change()
--
-- Por que é seguro: a função só é usada pelos triggers trg_log_price_change
-- (product_variants) e trg_log_price_change_products (products). O PostgreSQL
-- só confere EXECUTE na criação do trigger, não quando ele dispara — mesmo
-- critério de 20261115130200_sec001_revoke_anon_execute_trigger_functions.
-- Nenhum código chama a função direto (zero refs em src/ e supabase/functions/).
-- service_role mantém o EXECUTE.
--
-- Rollback: supabase/rollbacks/20261201105600_rollback.sql

REVOKE EXECUTE ON FUNCTION public.fn_log_price_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_log_price_change() TO service_role;
