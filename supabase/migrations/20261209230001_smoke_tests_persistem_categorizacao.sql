-- Liga fn_smoke_tests_categorization() (26 testes T01-T26 de governança de categorização) ao painel
-- /admin/observabilidade.
-- Causa: a função existe desde 20260611185921 mas nada a chama: fn_run_smoke_tests() não a inclui e o
--   cron smoke_tests_monthly só persiste fn_run_smoke_tests() via fn_run_and_persist_smoke_tests().
--   Medido em 2026-12-09 (leitura): T03, T16, T21, T25 e T26 já falham em produção e ninguém via.
-- Solução (diff mínimo): fn_run_and_persist_smoke_tests() passa a persistir TAMBÉM as linhas de
--   fn_smoke_tests_categorization() na mesma execução (mesmo ran_at), como
--   'categorization_<Txx>_<nome>', resultado '✅ PASS' / '❌ FAIL: esperado X obtido Y', categoria
--   'categorizacao'. fn_run_smoke_tests() NÃO é reescrita (corpo de ~300 linhas, evita conflito com
--   outras PRs); a execução roda como owner (SECURITY DEFINER), então não precisa de GRANT novo.
--   O resto do corpo é idêntico ao de produção (conferido via pg_get_functiondef em 2026-12-09).
-- Rollback: restaurar o corpo anterior de fn_run_and_persist_smoke_tests()
--   (arquivo supabase/rollbacks/20261209190001_rollback.sql)
--
-- GUARD: EXECUTE de fn_run_and_persist_smoke_tests() e de fn_smoke_tests_categorization() continua só
--        para service_role (CREATE OR REPLACE preserva a ACL). Front só via fn_admin_run_smoke_tests().

CREATE OR REPLACE FUNCTION public.fn_run_and_persist_smoke_tests()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_ran_at timestamptz := now();
  v_role   text;
BEGIN
  v_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), ''))::jsonb->>'role',
    ''
  );

  IF v_role NOT IN ('', 'service_role')
     AND NOT coalesce(public.is_admin_or_above((SELECT auth.uid())), false)
  THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  INSERT INTO public.smoke_test_runs (ran_at, test_name, result)
  SELECT v_ran_at, test_name, result
  FROM public.fn_run_smoke_tests();

  INSERT INTO public.smoke_test_runs (ran_at, test_name, test_category, result, details)
  SELECT v_ran_at,
         'categorization_' || c.test_id || '_' || c.test_name,
         'categorizacao',
         CASE WHEN COALESCE(c.passed, false)
              THEN '✅ PASS'
              ELSE '❌ FAIL: esperado ' || COALESCE(c.expected, 'NULL') || ' obtido ' || COALESCE(c.actual, 'NULL')
         END,
         'esperado ' || COALESCE(c.expected, 'NULL') || ' | obtido ' || COALESCE(c.actual, 'NULL')
  FROM public.fn_smoke_tests_categorization() AS c;
END
$function$;

-- A ACL viva herdou um GRANT EXECUTE TO authenticated de agente antigo (medido
-- em 2026-12-12: proacl = {postgres=X,service_role=X,authenticated=X}), entao a
-- guarda sozinha abortava. Aqui a ACL e restaurada para o desenho declarado
-- acima antes do post-check.
REVOKE EXECUTE ON FUNCTION public.fn_run_and_persist_smoke_tests() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_smoke_tests_categorization()    FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.fn_run_and_persist_smoke_tests() TO service_role;
GRANT  EXECUTE ON FUNCTION public.fn_smoke_tests_categorization()    TO service_role;

-- Post-check: ACL preservada (sem EXECUTE para authenticated/anon).
DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.fn_run_and_persist_smoke_tests()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_run_and_persist_smoke_tests()', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: fn_run_and_persist_smoke_tests() ficou executável por authenticated/anon';
  END IF;
END
$$;
