-- Migration: 20261201050004_revoke_zapp_catalog_stats_authenticated
-- Qualquer usuário logado deixa de conseguir executar
-- public.zapp_catalog_stats() (SECURITY DEFINER, KPIs agregados do catálogo
-- para o painel ZAPP). Só service_role (e o dono postgres) seguem com EXECUTE.
--
-- Causa: 20260912205759 fez REVOKE de PUBLIC/anon e GRANT a service_role, mas
-- o ALTER DEFAULT PRIVILEGES de postgres em public já tinha dado EXECUTE a
-- authenticated. A correção 20260915113458 consta no ledger
-- (schema_migrations: version presente, name NULL) mas nunca fez efeito:
-- proacl continua com authenticated=X e o COMMENT que ela define é NULL.
-- Como a versão já está no ledger, o workflow não a reaplica; por isso esta
-- migration nova, forward-only (a 20260915113458 não é reeditada).
-- P0 #27 da auditoria de 2026-11-28 (Pacotes de Aprovação #1/#2).
--
-- Verificado ao vivo em 2026-12-01 (doufsxqlfjyuvxuezpln, PG 17.6):
--   proacl = {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
--   prosecdef = true, proconfig = {search_path=public}, owner = postgres
--   has_function_privilege authenticated = true, anon = false, service_role = true
--   pg_depend: 0 dependentes; nenhuma função (prosrc), view ou cron.job a cita
--   logs do projeto nas últimas 24h: 0 ocorrências de zapp_catalog_stats
--   repo: nenhum call site em src/ nem supabase/functions/ (só types.ts)
--   O consumidor pretendido (painel ZAPP) usa service key -> service_role,
--   preservado e checado abaixo.
--
-- Rollback: supabase/rollbacks/20261201050004_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT has_function_privilege('authenticated','public.zapp_catalog_stats()','EXECUTE');  -- false
--   SELECT has_function_privilege('service_role','public.zapp_catalog_stats()','EXECUTE');   -- true
--   SELECT proacl FROM pg_proc WHERE oid = 'public.zapp_catalog_stats()'::regprocedure;
--     -- {postgres=X/postgres,service_role=X/postgres}

DO $precondition$
BEGIN
  IF to_regprocedure('public.zapp_catalog_stats()') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: public.zapp_catalog_stats() nao existe';
  END IF;
END
$precondition$;

REVOKE EXECUTE ON FUNCTION public.zapp_catalog_stats() FROM authenticated, PUBLIC;

DO $postcondition$
BEGIN
  IF has_function_privilege('authenticated', 'public.zapp_catalog_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcondition failed: authenticated ainda executa public.zapp_catalog_stats()';
  END IF;
  IF has_function_privilege('anon', 'public.zapp_catalog_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcondition failed: anon executa public.zapp_catalog_stats()';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.zapp_catalog_stats()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Postcondition failed: service_role perdeu EXECUTE em public.zapp_catalog_stats()';
  END IF;
END
$postcondition$;
