-- Rollback: 20261210160000_alerta_estoque_spot_parado
-- Desliga o cron e remove a funcao. As notificacoes ja gravadas em workspace_notifications
-- ficam (nada e apagado; o dono pode le-las ou marca-las como lidas).

DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'spot-estoque-parado-alerta';
END $rb$;

DROP FUNCTION IF EXISTS public.fn_alerta_estoque_spot_parado(numeric);
