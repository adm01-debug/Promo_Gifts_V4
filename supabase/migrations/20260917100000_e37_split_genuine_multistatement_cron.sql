-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Troca de UPDATEs bare por fn_cron_safe_run em 3 jobs.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Ja cumprido ao vivo: jobid 233 'ai-queue-stuck-cleanup' e jobid 559 'fantasmas-deactivate-guard'
-- executam SELECT public.fn_cron_safe_run(154::bigint, ...) e (166::bigint, ...) - exatamente o
-- padrao que a migration queria impor. O jobid 208 citado no original nao existe mais (virou 559),
-- e 'analyze-weekly-supplement' (agora 539) continua com ANALYZE bare, que e o caso benigno
-- previsto no proprio arquivo (ANALYZE nao precisa de chave de idempotencia).
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260917100000_e37_split_genuine_multistatement_cron.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)') IS NOT NULL
     AND EXISTS (SELECT 1 FROM cron.job j WHERE j.jobid=233 AND j.command LIKE '%fn_cron_safe_run%')
     AND EXISTS (SELECT 1 FROM cron.job j WHERE j.jobname='fantasmas-deactivate-guard' AND j.command LIKE '%fn_cron_safe_run%') THEN
    RAISE NOTICE 'no-op confirmado: jobs criticos ja usam fn_cron_safe_run';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (jobs criticos ja usam fn_cron_safe_run) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
