-- Rollback de 20261220120000_medallion_0_4_lockdown_rpcs_e_crons_267_271
-- Devolve: (1) EXECUTE de anon e authenticated nas 33 RPCs: as 7 do plano na mesma ordem de proacl de produção em 10/12/2026;
-- as outras 26 conforme o baseline 20261208120000 (anon, authenticated, service_role; PUBLIC em fn_promote_category_fallback e
-- fn_promote_packaging_to_gold e fn_enrich_packaging_post_promote), pois o proacl vivo delas não foi lido (a ordem dos aclitems pode diferir; o conjunto é o do baseline);
-- (2) fn_cron_safe_run sem a verificação de chave nula (definição viva, md5 4536ef251928bd8c57f000ead3ad9579);
-- (3) cron 267 com NULL::bigint e cron 253 com a chave 112; (4) cron 271 reagendado (ganha jobid novo; o jobname é o mesmo).
-- NÃO usar em condições normais: reabre as 7 funções internas para qualquer visitante.

-- (1) ACL: zera e reaplica na ordem viva (PUBLIC já não tinha EXECUTE)
DO $acl$
BEGIN
  IF to_regprocedure('public.fn_import_stock_from_spot(jsonb)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO anon;
    GRANT EXECUTE ON FUNCTION public.fn_import_stock_from_spot(jsonb) TO authenticated;
  END IF;
  IF to_regprocedure('public.fn_promote_supplier(uuid,integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_promote_supplier(uuid, integer) TO anon;
  END IF;
  IF to_regprocedure('public.fn_promote_variants_of_parent(uuid,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_promote_variants_of_parent(uuid, text) TO anon;
  END IF;
  IF to_regprocedure('public.fn_standardize_raw(uuid,text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_raw(uuid, text) TO anon;
  END IF;
  IF to_regprocedure('public.fn_standardize_variant(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_standardize_variant(uuid) TO anon;
  END IF;
  IF to_regprocedure('public.fn_xbz_to_silver(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_to_silver(uuid) TO anon;
  END IF;
  IF to_regprocedure('public.fn_xbz_batch_to_silver(integer)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) FROM PUBLIC, anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_xbz_batch_to_silver(integer) TO anon;
  END IF;
END
$acl$;

-- (1b) as outras 26: conjunto do baseline
DO $acl23$
DECLARE
  v_sig text;
  v_oid regprocedure;
  v_sigs text[] := ARRAY[
    'public.fn_asia_enrich_parent(uuid,text)',
    'public.fn_asia_wp_to_canonical(jsonb)',
    'public.fn_import_product_properties(uuid,text,text,text)',
    'public.fn_import_spot_image(text,text,text,integer,integer,integer)',
    'public.fn_import_stock_xbz(text)',
    'public.fn_import_xbz_image(uuid,text,text,text,integer,integer,integer)',
    'public.fn_ingest_asia_page(jsonb)',
    'public.fn_ingest_asia_product(jsonb)',
    'public.fn_promote_category_fallback(text)',
    'public.fn_promote_packaging_to_gold(uuid,integer)',
    'public.fn_spot_batch_to_silver(integer)',
    'public.fn_spot_image_list(text,text)',
    'public.fn_spot_split_list(text)',
    'public.fn_spot_to_silver(uuid)',
    'public.fn_standardize_parent(uuid,text)',
    'public.fn_xbz_derive_materials(text,text)',
    'public.fn_xbz_enrich_gold_extractors(uuid,integer,boolean)',
    'public.fn_xbz_enrich_gold_extractors(uuid,integer)',
    'public.fn_xbz_enrich_stock(uuid,text,numeric,numeric,boolean,numeric)',
    'public.fn_xbz_extract_min_quantity(jsonb)',
    'public.fn_xbz_parse_price(text,text)',
    'public.fn_xbz_site_collect(integer)',
    'public.fn_xbz_site_tick(integer,integer,integer,text)',
    'public.fn_enrich_packaging_post_promote(uuid,integer)',
    'public.fn_normalize_silver_all()',
    'public.fn_process_staged_product(uuid)'
  ];
BEGIN
  FOREACH v_sig IN ARRAY v_sigs LOOP
    v_oid := to_regprocedure(v_sig);
    IF v_oid IS NULL THEN CONTINUE; END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', v_oid);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', v_oid);
    IF v_sig IN ('public.fn_promote_category_fallback(text)', 'public.fn_promote_packaging_to_gold(uuid,integer)', 'public.fn_enrich_packaging_post_promote(uuid,integer)') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC', v_oid);
    END IF;
  END LOOP;
END
$acl23$;

-- (3) cron 267 volta a NULL::bigint (antes de recolocar a função sem a verificação, para o job nunca falhar entre os dois passos)
DO $cron267$
DECLARE
  v_jobid bigint;
  v_cmd   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'reconcile-category-products-count';
  IF FOUND AND v_cmd ~ 'fn_cron_safe_run\(\s*9267001::bigint\s*,' THEN
    PERFORM cron.alter_job(job_id := v_jobid,
      command := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)9267001::bigint(\s*,)', '\1' || 'NULL::bigint' || '\2'));
  END IF;
END
$cron267$;

-- (3b) cron 253 volta à chave 112
DO $cron253$
DECLARE
  v_jobid bigint;
  v_cmd   text;
BEGIN
  SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = 'purge-expired-restock-dates';
  IF FOUND AND v_cmd ~ 'fn_cron_safe_run\(\s*9253001::bigint\s*,' THEN
    PERFORM cron.alter_job(job_id := v_jobid,
      command := regexp_replace(v_cmd, '(fn_cron_safe_run\(\s*)9253001::bigint(\s*,)', '\1' || '112::bigint' || '\2'));
  END IF;
END
$cron253$;

-- (2) fn_cron_safe_run: definição viva de 10/12/2026 (md5 4536ef251928bd8c57f000ead3ad9579)
CREATE OR REPLACE FUNCTION public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer DEFAULT 45000, p_job_label text DEFAULT 'cron'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE v_start timestamptz := clock_timestamp(); v_duration_ms int;
BEGIN
  IF NOT pg_try_advisory_xact_lock(p_key) THEN
    RETURN format('[%s] SKIP: job ainda em execução (lock=%s)', p_job_label, p_key);
  END IF;
  EXECUTE format('SET LOCAL statement_timeout = %L', p_timeout_ms || 'ms');
  EXECUTE p_sql;
  v_duration_ms := EXTRACT(EPOCH FROM (clock_timestamp() - v_start)) * 1000;
  RETURN format('[%s] OK: %sms', p_job_label, v_duration_ms);
EXCEPTION
  WHEN query_canceled THEN
    RAISE WARNING 'fn_cron_safe_run [%] TIMEOUT após %ms (limite=%ms)', p_job_label,
      EXTRACT(EPOCH FROM (clock_timestamp() - v_start))::int * 1000, p_timeout_ms;
    RAISE EXCEPTION '[%] TIMEOUT após %ms (limite=%ms)', p_job_label,
      EXTRACT(EPOCH FROM (clock_timestamp() - v_start))::int * 1000, p_timeout_ms;
  WHEN OTHERS THEN
    RAISE WARNING 'fn_cron_safe_run [%] ERRO: %', p_job_label, SQLERRM;
    RAISE EXCEPTION '[%] ERRO: %', p_job_label, SQLERRM;
END; $function$;

-- (4) cron 271 reagendado como estava (só se ainda não existe). A tabela alvo não existe: o job volta a falhar,
-- exatamente como antes da migration.
DO $cron271$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-log-tables-weekly') THEN
    PERFORM cron.schedule('cleanup-log-tables-weekly', '7 3 * * 0',
$cmd$SELECT public.fn_cron_safe_run(50::bigint,
    'DELETE FROM public.cron_job_run_details_archive WHERE end_time < now() - interval ''90 days'';',
    44000, 'cleanup-log-weekly');$cmd$);
  END IF;
END
$cron271$;
