-- Rollback: 20261209040001_tags_automaticas_reaplicar_e_cron
-- Remove o cron e o wrapper. Tags já gravadas em product_tags não são tocadas.
DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'tags-auto-incremental';
END $rb$;
DROP FUNCTION IF EXISTS public.fn_admin_reapply_product_tags(integer, uuid, boolean);
