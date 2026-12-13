-- Migration: 20261224210000_cron_reconcile_categoria_chave_de_lock
-- Reaplica a chave de lock 9267001 no cron reconcile-category-products-count.
--
-- Rollback: supabase/rollbacks/20261224210000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 13/12/2026):
--  - cron.job jobid 587 `reconcile-category-products-count` (5,20,35,50 * * * *) chama
--    fn_cron_safe_run(NULL::bigint, ...). Desde a 20261220120000 a fn_cron_safe_run recusa p_key NULL,
--    então o job falha em TODA execução: 96 de 96 falhas nas últimas 24h ("p_key nulo"), e a contagem de
--    produtos por categoria não é reconciliada desde 12/12 16:05 (primeira execução do jobid 587).
--  - A 20261220120000 tinha trocado a chave para 9267001, mas a 20261207013000_reconcilia_crons_fora_de_banda
--    (versão menor, aplicada depois, em 12/12) fez unschedule + schedule do job com o comando antigo (NULL).
--    As outras duas correções da 20261220120000 continuam valendo: purge-expired-restock-dates com 9253001 e
--    cleanup-log-tables-weekly desagendado.
--
-- O que faz: mesmo bloco da 20261220120000 (B2), por jobname: só troca `NULL::bigint` por `9267001::bigint`
-- no primeiro argumento de fn_cron_safe_run; schedule e resto do comando intocados. Deriva -> exceção.

DO $cron_reconcile$
DECLARE
  v_jobid bigint;
  v_cmd   text;
  v_new   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'reconcile-category-products-count';
  IF NOT FOUND THEN
    RAISE NOTICE 'job reconcile-category-products-count não existe; nada a fazer';
    RETURN;
  END IF;
  IF v_cmd !~ 'fn_cron_safe_run\(\s*NULL::bigint\s*,' THEN
    IF v_cmd ~* 'fn_cron_safe_run\(\s*NULL\M' THEN
      RAISE EXCEPTION 'deriva: reconcile-category-products-count chama fn_cron_safe_run com NULL em formato inesperado: %', v_cmd;
    END IF;
    RAISE NOTICE 'comando já sem chave NULL; nada a fazer';
    RETURN;
  END IF;
  v_new := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)NULL::bigint(\s*,)', '\1' || '9267001::bigint' || '\2');
  PERFORM cron.alter_job(job_id := v_jobid, command := v_new);
  RAISE NOTICE 'chave 9267001 aplicada (jobid %)', v_jobid;
END
$cron_reconcile$;
