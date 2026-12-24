-- Rollback: 20261209080003_retencao_agenda_limpezas_orfas
-- Desagenda os 3 jobs e devolve o EXECUTE de authenticated em purge_old_rate_limits. Nenhuma linha apagada
-- volta (a limpeza é o efeito desejado). Os COMMENTs de duplicata/substituída ficam (só documentação).
SELECT cron.unschedule(jobid) FROM cron.job
 WHERE jobname IN ('frontend-telemetry-retention',
                   'cleanup-request-rate-limits',
                   'cleanup-expired-collections-trash');
GRANT EXECUTE ON FUNCTION public.purge_old_rate_limits() TO authenticated;
