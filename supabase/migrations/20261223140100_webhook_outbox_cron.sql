-- Item 361 do catalogo de auditoria (anexo A): os webhooks de saida nunca
-- rodam de fato.
--
-- `public.fn_process_webhook_outbox_batch(50)` existe e esta pronta em
-- producao (le `WEBHOOK_DISPATCHER_SECRET` do vault e chama a edge
-- `webhook-dispatcher` com x-dispatcher-secret), mas NENHUM cron a executa.
-- Os crons de webhook hoje sao apenas:
--   333 retry-failed-webhook-deliveries-10min, 552/549 nonces e locks,
--   557/332 limpeza de log, 558 log-sync, 556 alerta de falha.
-- Resultado: evento inserido em `webhook_outbox` fica parado para sempre.
--
-- Esta migration agenda o processamento a cada 2 minutos, com
-- fn_cron_safe_run (advisory lock + statement_timeout) como os demais jobs.

DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname = 'webhook-outbox-processor';
  PERFORM cron.schedule(
    'webhook-outbox-processor',
    '*/2 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(311213::bigint, $q$SELECT public.fn_process_webhook_outbox_batch(50);$q$, 120000, 'webhook-outbox');$cmd$
  );
END $sched$;
