-- Rollback de 20261224200000_fn_cron_safe_run_sem_authenticated
-- Devolve o proacl vivo de 13/12/2026: {postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}.
-- NÃO usar em condições normais: reabre SQL arbitrário como postgres para qualquer usuário logado.
DO $rb$
BEGIN
  IF to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION public.fn_cron_safe_run(bigint, text, integer, text) TO authenticated;
  END IF;
END
$rb$;
