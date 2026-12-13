-- Rollback de 20261223170000_cron_spot_customization_promote.sql
DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname = 'spot-cust-promote-daily';
END $sched$;

DROP FUNCTION IF EXISTS public.fn_spot_customization_promote_tick(uuid);
