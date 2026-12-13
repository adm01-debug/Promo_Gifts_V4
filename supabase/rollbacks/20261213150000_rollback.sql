-- Rollback de 20261213150000_spot_catalog_daily_sync
-- Reverte o coletor diario do catalogo SPOT. Nao apaga dado de negocio:
-- a tabela spot_catalog_absent_log fica, para que qualquer produto desativado
-- pelo mecanismo continue rastreavel e possa ser reativado a mao.

DO $unsched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'spot-catalog-daily-sync';
END $unsched$;

REVOKE ALL ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) FROM PUBLIC;
DROP FUNCTION IF EXISTS public.fn_spot_catalog_collect_sync(boolean, integer);

REVOKE ALL ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) FROM PUBLIC;
DROP FUNCTION IF EXISTS public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric);

REVOKE ALL ON FUNCTION public.fn_spot_catalog_promote_pending(integer) FROM PUBLIC;
DROP FUNCTION IF EXISTS public.fn_spot_catalog_promote_pending(integer);

DROP POLICY IF EXISTS spot_catalog_collect_log_auth_read ON public.spot_catalog_collect_log;
DROP TABLE IF EXISTS public.spot_catalog_collect_log;
