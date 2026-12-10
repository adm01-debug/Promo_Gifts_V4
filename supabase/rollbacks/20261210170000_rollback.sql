-- Rollback: 20261210170000_alerta_estoque_xbz_somarcas_parado
-- Desliga os dois crons e remove a funcao. As notificacoes ja gravadas em workspace_notifications
-- ficam (nada e apagado; o dono pode le-las ou marca-las como lidas). A SPOT nao e tocada.

DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname IN ('xbz-estoque-parado-alerta', 'somarcas-estoque-parado-alerta');
END $rb$;

DROP FUNCTION IF EXISTS public.fn_alerta_estoque_fornecedor_parado(text, numeric);
