-- Migration: 20261224200000_fn_cron_safe_run_sem_authenticated
-- Fecha EXECUTE de authenticated em public.fn_cron_safe_run(bigint, text, integer, text).
--
-- Rollback: supabase/rollbacks/20261224200000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 13/12/2026):
--  - fn_cron_safe_run é SECURITY DEFINER, dono postgres, e roda `EXECUTE` do texto recebido em p_sql. É o
--    executor genérico dos crons (73 jobs em cron.job, todos com username = postgres).
--  - proacl vivo: {postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}. Ou seja, qualquer
--    usuário logado chama POST /rest/v1/rpc/fn_cron_safe_run com SQL arbitrário e ele roda como postgres
--    (passa por cima de todo RLS, inclusive da trava de status de orçamento).
--  - A 20261022193000 já tinha feito REVOKE ... FROM PUBLIC, anon, authenticated. O authenticated voltou porque o
--    default privilege do postgres no schema public é {postgres=X,authenticated=X,service_role=X} (pg_default_acl):
--    toda recriação da função por DROP + CREATE devolve EXECUTE a authenticated, e o event trigger
--    evt_auto_revoke_secdef_public_execute só tira anon e PUBLIC.
--
-- Chamadores legítimos (nenhum perde acesso):
--  - pg_cron: roda como postgres (dono). - funções SQL SECURITY DEFINER que a chamam: rodam como postgres.
--  - service_role: mantém EXECUTE. - src/**, supabase/functions/**, scripts/**, .github/**: 0 chamadas RPC
--    (só aparece em src/integrations/supabase/types.ts, gerado).
--
-- Guarda: tests/sql/esteira/20_lockdown_rpcs_internas.sql caso 20.4c falha se authenticated ou anon voltarem a ter EXECUTE.

DO $lock$
BEGIN
  IF to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)') IS NULL THEN
    RAISE NOTICE 'fn_cron_safe_run não existe neste banco; nada a fazer';
    RETURN;
  END IF;
  REVOKE EXECUTE ON FUNCTION public.fn_cron_safe_run(bigint, text, integer, text) FROM PUBLIC, anon, authenticated;
  GRANT  EXECUTE ON FUNCTION public.fn_cron_safe_run(bigint, text, integer, text) TO service_role;

  IF has_function_privilege('authenticated', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_cron_safe_run(bigint,text,integer,text)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION 'fn_cron_safe_run continua executável por anon/authenticated após o REVOKE';
  END IF;
END
$lock$;
