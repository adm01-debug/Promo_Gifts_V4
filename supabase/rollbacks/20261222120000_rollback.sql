-- Rollback de 20261222120000_fix_cleanup_webhook_logs_column_and_cron.sql
-- Desfaz o agendamento e a correcao. O corpo anterior de cleanup_webhook_logs()
-- (criado em 20260419132122_f0173d5d) filtrava inbound_webhook_events por
-- received_at, coluna inexistente — reaplicar aquele corpo reintroduziria o erro
-- 42703 e abortaria a limpeza inteira. Por isso o rollback remove apenas os dois
-- jobs de cron: a funcao corrigida pode ficar (ela e inerte sem agendamento).
SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname IN ('cleanup-webhook-logs-daily', 'retry-failed-webhook-deliveries-10min');