-- Rollback de 20261224210000_cron_reconcile_categoria_chave_de_lock
-- Devolve a chave NULL (comando vivo de 13/12/2026). NÃO usar em condições normais: o job volta a falhar
-- em toda execução, porque fn_cron_safe_run recusa p_key NULL.
DO $rb$
DECLARE
  v_jobid bigint;
  v_cmd   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'reconcile-category-products-count';
  IF NOT FOUND OR v_cmd !~ 'fn_cron_safe_run\(\s*9267001::bigint\s*,' THEN
    RAISE NOTICE 'nada a desfazer';
    RETURN;
  END IF;
  PERFORM cron.alter_job(job_id := v_jobid,
    command := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)9267001::bigint(\s*,)', '\1' || 'NULL::bigint' || '\2'));
END
$rb$;
