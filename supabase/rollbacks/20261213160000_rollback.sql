-- Rollback de 20261213160000_revoga_execute_secd_internal_authenticated.sql
-- Devolve o EXECUTE de PUBLIC (estado original: funcao nasce com EXECUTE para
-- PUBLIC, que anon e authenticated herdam) nas funcoes registradas em
-- public.secd_execute_revoked e apaga o registro.

DO $$
DECLARE
  r     record;
  v_fn  record;
  v_qtd int := 0;
BEGIN
  FOR r IN SELECT nome FROM public.secd_execute_revoked LOOP
    FOR v_fn IN
      SELECT p.oid
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = r.nome
         AND p.prosecdef
    LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC', v_fn.oid::regprocedure);
      v_qtd := v_qtd + 1;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'rollback secd revoke: % funcao(oes) re-concedida(s) a PUBLIC', v_qtd;
END $$;

DROP TABLE IF EXISTS public.secd_execute_revoked;
