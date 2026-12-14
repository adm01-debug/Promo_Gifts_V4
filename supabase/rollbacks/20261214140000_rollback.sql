-- Rollback de 20261214140000_relock_esteira_rpcs_internas
--
-- ATENCAO: este rollback devolve as 33 RPCs ao estado ANTERIOR, que e inseguro
-- (EXECUTE para authenticated herdado do pg_default_acl). So use se a migration
-- precisar ser retirada por quebrar algum chamador legitimo.

BEGIN;

DROP EVENT TRIGGER IF EXISTS evt_relock_esteira_rpcs_internas;

DO $rb$
DECLARE
  r     record;
  v_oid regprocedure;
BEGIN
  IF to_regclass('public.esteira_rpcs_protegidas') IS NULL THEN
    RETURN;
  END IF;
  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    CONTINUE WHEN v_oid IS NULL;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_oid);
  END LOOP;
END $rb$;

DROP FUNCTION IF EXISTS public.fn_relock_esteira_rpcs_internas();
DROP FUNCTION IF EXISTS public.fn_lockdown_esteira_rpcs_internas();
DROP TABLE IF EXISTS public.esteira_rpcs_protegidas;

COMMIT;