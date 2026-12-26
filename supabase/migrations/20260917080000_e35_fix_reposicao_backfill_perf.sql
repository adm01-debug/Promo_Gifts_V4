-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Performance do backfill de reposicao (E35).
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- O job hoje e jobid 588 'reposicao-backfill-hourly', schedule '42 */4 * * *', active=true, e o
-- comando e SELECT public.fn_reposicao_backfill_today() (o original esperava jobid=117 com
-- 'fn_aggregate_stock_daily' e schedule '5 * * * *'). Ou seja: o job foi redesenhado por outra
-- via depois de 2026-09-17 e a premissa desta migration (jobid/schedule/funcao) nao existe mais.
-- fn_aggregate_stock_daily(date) continua no banco e correta para uso manual.
-- ATENCAO OPERACIONAL (medido 2026-12-12): o job 588 tem 0 execucoes historicas em
-- cron.job_run_details - 71 dos 162 jobs ativos estao na mesma situacao, com cron.max_running_jobs=32.
-- Isso e saturacao do pg_cron, nao desta migration; tratado fora do lote de migrations.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260917080000_e35_fix_reposicao_backfill_perf.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regprocedure('public.fn_aggregate_stock_daily(date)') IS NOT NULL
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname='reposicao-backfill-hourly' AND active) THEN
    RAISE NOTICE 'no-op confirmado: job de reposicao existe e esta ativo (redesenhado)';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (job de reposicao existe e esta ativo (redesenhado)) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
