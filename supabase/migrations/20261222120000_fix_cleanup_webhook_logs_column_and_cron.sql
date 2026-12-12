-- Renumerada de 20261208120000 para 20261222120000 em 2026-12-12: a versao 20261208120000 ja pertence a outra
-- migration (colisao de nome que reprovava scripts/check-migration-filename-contract.mjs).
-- Conteudo inalterado, fora este cabecalho e o proprio carimbo de versao.
-- Corrige a limpeza de logs de webhook do Connections Hub.
--
-- Causa: public.cleanup_webhook_logs() (criada em
-- 20260419132122_f0173d5d) filtra inbound_webhook_events por received_at,
-- coluna que nao existe (a tabela tem created_at e processed_at). Em producao
-- a funcao levanta "column received_at does not exist" e aborta inteira: nenhum
-- dos tres DELETEs (webhook_deliveries, inbound_webhook_events,
-- webhook_delivery_metrics) chega a ser confirmado.
--
-- E nenhuma das duas funcoes de manutencao estava agendada no pg_cron
-- (consultado cron.job em 2026-12-08: zero jobs com cleanup_webhook_logs ou
-- retry_failed_webhook_deliveries), ao contrario do que afirma o comentario de
-- supabase/functions/connections-hub-audit/index.ts.

CREATE OR REPLACE FUNCTION public.cleanup_webhook_logs()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_outbound int;
  v_deleted_inbound int;
  v_deleted_metrics int;
BEGIN
  WITH del AS (
    DELETE FROM public.webhook_deliveries
    WHERE delivered_at < now() - interval '90 days'
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted_outbound FROM del;

  WITH del AS (
    DELETE FROM public.inbound_webhook_events
    WHERE created_at < now() - interval '90 days'
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted_inbound FROM del;

  WITH del AS (
    DELETE FROM public.webhook_delivery_metrics
    WHERE occurred_at < now() - interval '90 days'
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted_metrics FROM del;

  RETURN jsonb_build_object(
    'ok', true,
    'deleted_outbound', v_deleted_outbound,
    'deleted_inbound', v_deleted_inbound,
    'deleted_metrics', v_deleted_metrics,
    'ran_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_webhook_logs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_webhook_logs() TO postgres, service_role;

COMMENT ON FUNCTION public.cleanup_webhook_logs() IS
'Onda 9: Apaga registros com mais de 90 dias em webhook_deliveries, inbound_webhook_events e webhook_delivery_metrics.';

-- Agendamento idempotente (remover antes de recriar).
SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname IN ('cleanup-webhook-logs-daily', 'retry-failed-webhook-deliveries-10min');

-- Limpeza diaria as 04:10 UTC (fora das janelas de refresh das MVs).
SELECT cron.schedule(
  'cleanup-webhook-logs-daily',
  '10 4 * * *',
  $$SELECT public.cleanup_webhook_logs()$$
);

-- Reprocessamento dos webhooks falhados a cada 10 minutos (o dispatcher tem
-- backoff proprio por tentativa dentro da funcao).
SELECT cron.schedule(
  'retry-failed-webhook-deliveries-10min',
  '*/10 * * * *',
  $cron$SELECT public.retry_failed_webhook_deliveries()$cron$
);
