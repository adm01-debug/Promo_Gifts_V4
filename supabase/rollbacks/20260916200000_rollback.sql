-- Rollback: 20260916200000_e17_revoke_public_fn_super_filtro.sql
--
-- Desfaz o REVOKE de EXECUTE do pseudo-papel PUBLIC em
-- public.fn_super_filtro(...), devolvendo o ACL ao estado anterior à
-- migration: a entrada "=X/postgres" (GRANT a PUBLIC, sem nome de role antes
-- do "=") volta a existir em pg_proc.proacl.
--
-- Estado de origem, medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-02,
-- antes de a migration ser aplicada:
--   proacl = {=X/postgres,postgres=X/postgres,anon=X/postgres,
--             authenticated=X/postgres,service_role=X/postgres}
-- Isto confirma que PUBLIC AINDA tem EXECUTE hoje — a migration 20260916200000
-- nunca foi aplicada (ausente de supabase_migrations.schema_migrations).
--
-- Reverter isto reabre a superfície que a migration fecha: qualquer role nova
-- criada no banco volta a herdar EXECUTE nesta função SECURITY DEFINER sem
-- revisão consciente. Só rode se a aplicação da migration tiver quebrado algum
-- consumidor que depende do grant a PUBLIC — e, nesse caso, o correto é dar
-- GRANT nomeado àquela role específica, não devolver o grant a PUBLIC.
--
-- Idempotente: GRANT sobre privilégio já existente é no-op.

DO $precondition$
BEGIN
  IF to_regprocedure(
    'public.fn_super_filtro(text, text, uuid, text[], boolean, numeric, numeric, text[], boolean, boolean, boolean, boolean, text[], text[], text[], text[], boolean, integer, integer, text)'
  ) IS NULL THEN
    RAISE EXCEPTION 'Rollback abortado: public.fn_super_filtro com a assinatura esperada não existe';
  END IF;
END;
$precondition$;

GRANT EXECUTE ON FUNCTION public.fn_super_filtro(
  text, text, uuid, text[], boolean, numeric, numeric, text[], boolean, boolean,
  boolean, boolean, text[], text[], text[], text[], boolean, integer, integer, text
) TO PUBLIC;

DO $postcondition$
DECLARE
  v_sig text := 'public.fn_super_filtro(text, text, uuid, text[], boolean, numeric, numeric, text[], boolean, boolean, boolean, boolean, text[], text[], text[], text[], boolean, integer, integer, text)';
BEGIN
  IF NOT has_function_privilege('public', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: PUBLIC continua sem EXECUTE em fn_super_filtro';
  END IF;

  -- Os grants nomeados nunca foram tocados pela migration; confere que seguem lá.
  IF NOT has_function_privilege('anon', v_sig, 'EXECUTE')
     OR NOT has_function_privilege('authenticated', v_sig, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_sig, 'EXECUTE') THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: um dos grants nomeados (anon/authenticated/service_role) desapareceu';
  END IF;
END;
$postcondition$;
