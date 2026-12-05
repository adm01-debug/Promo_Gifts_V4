-- Rollback: 20261205130000_spot_stock_auto_collect_pg_net
-- Remove a coleta horaria de estoque SPOT. O cron 265 (spot-stock-fast-sync)
-- continua como estava antes, lendo o bronze e recusando estoque velho.

DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname IN ('spot-stock-collect-dispatch', 'spot-stock-collect-harvest');
END $rb$;

DROP FUNCTION IF EXISTS public.fn_spot_stock_collect_harvest();
DROP FUNCTION IF EXISTS public.fn_spot_stock_collect_dispatch();
DROP TABLE IF EXISTS public.spot_stock_collect_log;