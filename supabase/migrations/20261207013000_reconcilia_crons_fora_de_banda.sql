-- Migration: 20261207013000_reconcilia_crons_fora_de_banda.sql
-- Rollback:   supabase/rollbacks/20261207013000_rollback.sql
-- Issue:      #4263

-- =============================================================================
-- Reconciliacao de cron.job: 81 jobs ativos em producao sem migration versionada
--
-- Origem: drift-check da issue #4263 (log 9875807b, ran_at 2026-11-30).
-- Os jobs abaixo foram criados FORA DE BANDA (SQL editor / Lovable) e nao
-- existem em nenhuma migration do repositorio. Sem esta migration, um rebuild
-- do banco sobe sem 81 automacoes (limpezas, alertas, sincronizacoes, vacuums).
--
-- Estrategia idempotente: cron.unschedule por nome (ignora ausente) e em seguida
-- cron.schedule com o comando/schedule EXATAMENTE como esta em producao.
-- Jobs inativos (active=false) sao recriados e desativados em seguida.
-- =============================================================================

-- alert-products-without-images
DO $$ BEGIN PERFORM cron.unschedule('alert-products-without-images'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('alert-products-without-images', '0 8 * * *', $cron$SELECT public.fn_alert_products_without_images();$cron$);

-- alert-supplier-settings-incomplete
DO $$ BEGIN PERFORM cron.unschedule('alert-supplier-settings-incomplete'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('alert-supplier-settings-incomplete', '0 9 * * *', $cron$SELECT public.fn_alert_supplier_settings_incomplete();$cron$);

-- analyze-dictionaries-daily
DO $$ BEGIN PERFORM cron.unschedule('analyze-dictionaries-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('analyze-dictionaries-daily', '0 2 * * *', $cron$SELECT public.fn_analyze_dictionaries()$cron$);

-- analyze-weekly-supplement
DO $$ BEGIN PERFORM cron.unschedule('analyze-weekly-supplement'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('analyze-weekly-supplement', '0 3 * * 6', $cron$
    ANALYZE public.stock_daily_summary;
    ANALYZE public.mv_product_images_audit;
    ANALYZE public.image_backfill_queue;
    ANALYZE public.variant_supplier_sources;
    ANALYZE public.produtos_padronizacao;
    ANALYZE public.product_properties;
    ANALYZE public.xbz_gallery_staging;
    ANALYZE public.xbz_upload_mapping;
    ANALYZE public.supplier_customization_options_raw;
    ANALYZE public.product_tags;
  $cron$);

-- anon-insert-rate-purge
DO $$ BEGIN PERFORM cron.unschedule('anon-insert-rate-purge'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('anon-insert-rate-purge', '1,16,31,46 * * * *', $cron$DELETE FROM public.anon_insert_rate WHERE window_start < now() - interval '2 hours'$cron$);

-- asia-stock-sync
DO $$ BEGIN PERFORM cron.unschedule('asia-stock-sync'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('asia-stock-sync', '52 * * * *', $cron$select public.fn_process_asia_stock_pending(500);$cron$);

-- auto-block-offenders
DO $$ BEGIN PERFORM cron.unschedule('auto-block-offenders'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('auto-block-offenders', '1,16,31,46 * * * *', $cron$SELECT public.fn_cron_safe_run(23::bigint, 'SELECT public.auto_block_extreme_offenders();', 44000, 'auto-block-offenders');$cron$);

-- backfill-queue-reap-stuck
DO $$ BEGIN PERFORM cron.unschedule('backfill-queue-reap-stuck'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('backfill-queue-reap-stuck', '2,17,32,47 * * * *', $cron$SELECT public.fn_backfill_queue_reap_stuck(30, 5);$cron$);

-- category-resync-weekly
DO $$ BEGIN PERFORM cron.unschedule('category-resync-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('category-resync-weekly', '0 2 * * 0', $cron$SELECT public.fn_resync_all_category_counts()$cron$);

-- cleanup-expired-auth-sessions
DO $$ BEGIN PERFORM cron.unschedule('cleanup-expired-auth-sessions'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-expired-auth-sessions', '0 4 * * *', $cron$SELECT public.cleanup_expired_auth_sessions()$cron$);

-- cleanup-expired-favorites-trash
DO $$ BEGIN PERFORM cron.unschedule('cleanup-expired-favorites-trash'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-expired-favorites-trash', '15 2 * * *', $cron$
      DELETE FROM public.favorite_items_trash
      WHERE expires_at IS NOT NULL
        AND expires_at < now();
    $cron$);

-- cleanup-notifications
DO $$ BEGIN PERFORM cron.unschedule('cleanup-notifications'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-notifications', '10 3 * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/cleanup-notifications',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- cleanup-novelties
DO $$ BEGIN PERFORM cron.unschedule('cleanup-novelties'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-novelties', '5 4 * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/cleanup-novelties',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- cleanup-product-webhook-nonces-hourly
DO $$ BEGIN PERFORM cron.unschedule('cleanup-product-webhook-nonces-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-product-webhook-nonces-hourly', '17 * * * *', $cron$ SELECT public.cleanup_expired_webhook_request_nonces(); $cron$);

-- cleanup-security-logs
DO $$ BEGIN PERFORM cron.unschedule('cleanup-security-logs'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-security-logs', '30 3 * * *', $cron$SELECT public.cleanup_security_logs();$cron$);

-- cleanup-skipped-backfill-items
DO $$ BEGIN PERFORM cron.unschedule('cleanup-skipped-backfill-items'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-skipped-backfill-items', '0 2 * * 0', $cron$DELETE FROM public.image_backfill_queue
     WHERE status = 'skipped'
       AND created_at < NOW() - INTERVAL '48 hours'
       AND (
         (task = 'content_hash' AND EXISTS (
           SELECT 1 FROM product_images pi WHERE pi.id = image_backfill_queue.product_image_id AND pi.content_hash IS NOT NULL))
         OR (task = 'blurhash' AND EXISTS (
           SELECT 1 FROM product_images pi WHERE pi.id = image_backfill_queue.product_image_id AND pi.blurhash IS NOT NULL))
         OR (task = 'reupload' AND EXISTS (
           SELECT 1 FROM product_images pi WHERE pi.id = image_backfill_queue.product_image_id AND pi.cf_sync_status = 'verified'))
       )$cron$);

-- cleanup-webhook-delivery-locks-hourly
DO $$ BEGIN PERFORM cron.unschedule('cleanup-webhook-delivery-locks-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cleanup-webhook-delivery-locks-hourly', '47 * * * *', $cron$ SELECT public.cleanup_stale_webhook_locks(); $cron$);

-- comparison-price-watcher
DO $$ BEGIN PERFORM cron.unschedule('comparison-price-watcher'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('comparison-price-watcher', '40 6 * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/comparison-price-watcher',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- cron_job_run_details_purge_weekly
DO $$ BEGIN PERFORM cron.unschedule('cron_job_run_details_purge_weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('cron_job_run_details_purge_weekly', '0 4 * * 0', $cron$ DELETE FROM cron.job_run_details WHERE start_time < now() - interval '14 days' $cron$);

-- daily-expire-quotes
DO $$ BEGIN PERFORM cron.unschedule('daily-expire-quotes'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('daily-expire-quotes', '30 3 * * *', $cron$ SELECT public.fn_expire_overdue_quotes(); $cron$);

-- dispatcher-failure-alert
DO $$ BEGIN PERFORM cron.unschedule('dispatcher-failure-alert'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('dispatcher-failure-alert', '5,20,35,50 * * * *', $cron$SELECT public.fn_alert_dispatcher_failures();$cron$);

-- dispatcher-log-cleanup
DO $$ BEGIN PERFORM cron.unschedule('dispatcher-log-cleanup'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('dispatcher-log-cleanup', '0 3 * * 0', $cron$SELECT * FROM public.fn_cleanup_webhook_dispatcher_log();$cron$);

-- dispatcher-log-sync
DO $$ BEGIN PERFORM cron.unschedule('dispatcher-log-sync'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('dispatcher-log-sync', '*/2 * * * *', $cron$SELECT * FROM public.fn_sync_dispatcher_log_from_net();$cron$);
SELECT cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname = 'dispatcher-log-sync'), active := false);

-- fantasmas-deactivate-guard
DO $$ BEGIN PERFORM cron.unschedule('fantasmas-deactivate-guard'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('fantasmas-deactivate-guard', '4,34 * * * *', $cron$
  SELECT public.fn_cron_safe_run(166::bigint, $sql$
    UPDATE products SET is_active = false, updated_at = now()
    WHERE is_active = true AND supplier_reference IS NULL AND sku IS NULL AND supplier_id IS NOT NULL;
    UPDATE products SET is_active = false, updated_at = now()
    WHERE 'active' = ANY(COALESCE(locked_fields, '{}')) AND is_active = true;
    UPDATE products SET is_active = true, updated_at = now()
    WHERE sku LIKE 'XBZ-MANUAL-%' AND is_active = false AND is_deleted = false;
  $sql$, 44000, 'fantasmas-guard');
  $cron$);

-- favorites-watcher
DO $$ BEGIN PERFORM cron.unschedule('favorites-watcher'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('favorites-watcher', '20 6 * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/favorites-watcher',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- fix_price_verified_drift_daily
DO $$ BEGIN PERFORM cron.unschedule('fix_price_verified_drift_daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('fix_price_verified_drift_daily', '15 3 * * *', $cron$
  UPDATE public.products
  SET price_last_verified_at = GREATEST(
        COALESCE(price_last_verified_at, '2000-01-01'::timestamptz),
        COALESCE(price_updated_at,       '2000-01-01'::timestamptz),
        COALESCE(last_sync_at,           '2000-01-01'::timestamptz)
      )
  WHERE price_last_verified_at < price_updated_at
    AND is_active = TRUE;
  $cron$);

-- generate-blurhashes
DO $$ BEGIN PERFORM cron.unschedule('generate-blurhashes'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('generate-blurhashes', '40 9-23/2 * * *', $cron$SELECT net.http_post(
    url := public.get_edge_functions_base_url() || '/functions/v1/generate-blurhashes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || public.get_edge_anon_key(),
      'x-cron-secret', public.get_edge_function_secret('GENERATE_BLURHASHES_CRON_SECRET')
    ),
    body := '{"trigger":"cron"}'::jsonb,
    timeout_milliseconds := 55000
  )$cron$);

-- hash-product-images
DO $$ BEGIN PERFORM cron.unschedule('hash-product-images'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('hash-product-images', '26 9-23/2 * * *', $cron$SELECT net.http_post(
    url := public.get_edge_functions_base_url() || '/functions/v1/hash-product-images',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || public.get_edge_anon_key(),
      'x-cron-secret', public.get_edge_function_secret('HASH_PRODUCT_IMAGES_CRON_SECRET')
    ),
    body := '{"trigger":"cron"}'::jsonb,
    timeout_milliseconds := 55000
  )$cron$);

-- kill_switch_hits_purge_weekly
DO $$ BEGIN PERFORM cron.unschedule('kill_switch_hits_purge_weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kill_switch_hits_purge_weekly', '0 4 * * 0', $cron$
        DELETE FROM public.kill_switch_hits 
        WHERE occurred_at < now() - interval '30 days';
      $cron$);

-- kit-component-variant-skus-refresh
DO $$ BEGIN PERFORM cron.unschedule('kit-component-variant-skus-refresh'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-component-variant-skus-refresh', '20 */6 * * *', $cron$SELECT public.fn_refresh_kit_component_variant_skus();$cron$);

-- kit-enrich-daily
DO $$ BEGIN PERFORM cron.unschedule('kit-enrich-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-enrich-daily', '45 3 * * *', $cron$SELECT public.fn_enrich_kits_daily();$cron$);

-- kit-ficha-fetch
DO $$ BEGIN PERFORM cron.unschedule('kit-ficha-fetch'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-ficha-fetch', '12 1,4,7 * * *', $cron$SELECT public.fn_xbz_ficha_run_batch(10);$cron$);

-- kit-ficha-parse-site
DO $$ BEGIN PERFORM cron.unschedule('kit-ficha-parse-site'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-ficha-parse-site', '33 1-8 * * *', $cron$SELECT public.fn_parse_xbz_ficha_site_batch(p_limit := 50);$cron$);

-- kit-ficha-promote
DO $$ BEGIN PERFORM cron.unschedule('kit-ficha-promote'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-ficha-promote', '38 * * * *', $cron$SELECT public.fn_promote_kit_ficha_staging();$cron$);

-- kit-material-propagate
DO $$ BEGIN PERFORM cron.unschedule('kit-material-propagate'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('kit-material-propagate', '10 */6 * * *', $cron$SELECT public.fn_kit_material_quick_propagate();$cron$);

-- magazine-cleanup-nightly
DO $$ BEGIN PERFORM cron.unschedule('magazine-cleanup-nightly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('magazine-cleanup-nightly', '15 3 * * *', $cron$ SELECT * FROM public.magazine_cleanup_all(); $cron$);

-- magazine-partition-maintenance
DO $$ BEGIN PERFORM cron.unschedule('magazine-partition-maintenance'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('magazine-partition-maintenance', '0 4 * * *', $cron$SELECT public.magazine_ensure_view_event_partitions(3);$cron$);

-- magazine-view-rollup-hourly
DO $$ BEGIN PERFORM cron.unschedule('magazine-view-rollup-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('magazine-view-rollup-hourly', '5 * * * *', $cron$ SELECT public.magazine_rollup_view_counts(); $cron$);

-- monitor-connections
DO $$ BEGIN PERFORM cron.unschedule('monitor-connections'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('monitor-connections', '* * * * *', $cron$SELECT public.fn_capture_connection_snapshot();$cron$);
SELECT cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname = 'monitor-connections'), active := false);

-- novelties-safeguard-hourly
DO $$ BEGIN PERFORM cron.unschedule('novelties-safeguard-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('novelties-safeguard-hourly', '5 * * * *', $cron$SELECT fn_reactivate_valid_novelties()$cron$);

-- novelties-sync-bihourly
DO $$ BEGIN PERFORM cron.unschedule('novelties-sync-bihourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('novelties-sync-bihourly', '20 */2 * * *', $cron$ SELECT public.fn_sync_product_novelties(); $cron$);

-- pgss-history-weekly
DO $$ BEGIN PERFORM cron.unschedule('pgss-history-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('pgss-history-weekly', '41 3 * * 1', $cron$SELECT public.fn_cron_safe_run(
    169::bigint,
    'INSERT INTO ops.pgss_history (queryid, fn_name, calls, total_exec_time, mean_exec_time, stddev_exec_time, max_exec_time) '
    'SELECT queryid, coalesce((regexp_match(query, ''"public"\."([a-zA-Z0-9_]+)"''))[1], (regexp_match(query, ''FROM ([a-zA-Z0-9_]+)\(''))[1]) AS fn_name, '
    'calls, total_exec_time, mean_exec_time, stddev_exec_time, max_exec_time '
    'FROM extensions.pg_stat_statements '
    'WHERE query ILIKE ''%pgrst_call%'';',
    45000,
    'pgss-history-weekly'
  );$cron$);

-- pipeline-health-check-4h
DO $$ BEGIN PERFORM cron.unschedule('pipeline-health-check-4h'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('pipeline-health-check-4h', '1 */4 * * *', $cron$SELECT public.fn_run_pipeline_health_check()$cron$);

-- pipeline-health-hourly
DO $$ BEGIN PERFORM cron.unschedule('pipeline-health-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('pipeline-health-hourly', '15 * * * *', $cron$insert into public.pipeline_run_log(job, finished_at, duration_s, status, result)
       select 'health', now(), 0, 'ok', public.fn_pipeline_health();$cron$);

-- pipeline-run-log-purge-weekly
DO $$ BEGIN PERFORM cron.unschedule('pipeline-run-log-purge-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('pipeline-run-log-purge-weekly', '0 4 * * 0', $cron$delete from public.pipeline_run_log where started_at < now() - interval '30 days';$cron$);

-- populate-novelties-from-supplier
DO $$ BEGIN PERFORM cron.unschedule('populate-novelties-from-supplier'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('populate-novelties-from-supplier', '5 3 * * *', $cron$SELECT fn_populate_novelties_from_supplier()$cron$);

-- process-scheduled-reports
DO $$ BEGIN PERFORM cron.unschedule('process-scheduled-reports'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('process-scheduled-reports', '5 * * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/process-scheduled-reports',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- purge_crm_callback_events_daily
DO $$ BEGIN PERFORM cron.unschedule('purge_crm_callback_events_daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('purge_crm_callback_events_daily', '17 3 * * *', $cron$SELECT public.purge_old_crm_callback_events();$cron$);

-- purge-kit-quote-requests
DO $$ BEGIN PERFORM cron.unschedule('purge-kit-quote-requests'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('purge-kit-quote-requests', '23 3 * * 0', $cron$
    DELETE FROM public.kit_quote_requests
    WHERE created_at < now() - interval '30 days';
  $cron$);

-- purge-kit-save-requests
DO $$ BEGIN PERFORM cron.unschedule('purge-kit-save-requests'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('purge-kit-save-requests', '17 3 * * 0', $cron$
    DELETE FROM public.kit_save_requests
    WHERE created_at < now() - interval '30 days';
  $cron$);

-- purge-magazine-duplicate-requests
DO $$ BEGIN PERFORM cron.unschedule('purge-magazine-duplicate-requests'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('purge-magazine-duplicate-requests', '31 3 * * 0', $cron$
    DELETE FROM public.magazine_duplicate_requests
    WHERE created_at < now() - interval '30 days';
  $cron$);

-- reconcile-category-products-count
DO $$ BEGIN PERFORM cron.unschedule('reconcile-category-products-count'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('reconcile-category-products-count', '5,20,35,50 * * * *', $cron$SELECT public.fn_cron_safe_run(
      NULL::bigint,
      'SELECT public.fn_reconcile_category_products_count()',
      44000,
      'reconcile-products-count'
  );$cron$);

-- reposicao-backfill-hourly
DO $$ BEGIN PERFORM cron.unschedule('reposicao-backfill-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('reposicao-backfill-hourly', '42 */4 * * *', $cron$SELECT public.fn_reposicao_backfill_today();$cron$);

-- resync-product-physical-weekly
DO $$ BEGIN PERFORM cron.unschedule('resync-product-physical-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('resync-product-physical-weekly', '0 3 * * 0', $cron$SELECT fn_resync_product_physical_all()$cron$);

-- revoke-truncate-daily
DO $$ BEGIN PERFORM cron.unschedule('revoke-truncate-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('revoke-truncate-daily', '5 0 * * *', $cron$SELECT fn_revoke_truncate_public()$cron$);

-- send-digest
DO $$ BEGIN PERFORM cron.unschedule('send-digest'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('send-digest', '0 8 * * 1', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/send-digest',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- send-scheduled-reports
DO $$ BEGIN PERFORM cron.unschedule('send-scheduled-reports'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('send-scheduled-reports', '10 * * * *', $cron$SELECT net.http_post(url:='https://doufsxqlfjyuvxuezpln.supabase.co/functions/v1/send-scheduled-reports',headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',public.get_edge_function_secret('CRON_SECRET')),body:='{"trigger":"cron"}'::jsonb,timeout_milliseconds:=55000)$cron$);

-- seo-recalculate-stale-scores
DO $$ BEGIN PERFORM cron.unschedule('seo-recalculate-stale-scores'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('seo-recalculate-stale-scores', '30 5 * * *', $cron$
    SELECT fn_update_all_seo_scores(
        p_only_stale  := true,
        p_supplier_id := NULL::uuid
    );
    $cron$);

-- sm-stock-guard
DO $$ BEGIN PERFORM cron.unschedule('sm-stock-guard'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sm-stock-guard', '51 * * * *', $cron$SELECT public.fn_cron_safe_run(81::bigint, 'SELECT public.fn_sm_stock_guard();', 44000, 'sm-stock-guard');$cron$);

-- sm-url-map-rebuild
DO $$ BEGIN PERFORM cron.unschedule('sm-url-map-rebuild'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sm-url-map-rebuild', '30 3 * * *', $cron$SELECT public.fn_sm_url_map_build()$cron$);

-- sm-variant-coherence-guard
DO $$ BEGIN PERFORM cron.unschedule('sm-variant-coherence-guard'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sm-variant-coherence-guard', '57 * * * *', $cron$SELECT public.fn_cron_safe_run(80::bigint, 'SELECT public.fn_sm_variant_coherence_guard();', 44000, 'sm-variant-guard');$cron$);

-- smoke_tests_monthly
DO $$ BEGIN PERFORM cron.unschedule('smoke_tests_monthly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('smoke_tests_monthly', '0 3 1 * *', $cron$ SELECT public.fn_run_and_persist_smoke_tests(); $cron$);

-- spot-stock-collect-dispatch
DO $$ BEGIN PERFORM cron.unschedule('spot-stock-collect-dispatch'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('spot-stock-collect-dispatch', '5 * * * *', $cron$SELECT public.fn_cron_safe_run(112::bigint, 'SELECT public.fn_spot_stock_collect_dispatch();', 44000, 'spot-collect-dispatch');$cron$);

-- spot-stock-collect-harvest
DO $$ BEGIN PERFORM cron.unschedule('spot-stock-collect-harvest'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('spot-stock-collect-harvest', '25 * * * *', $cron$SELECT public.fn_cron_safe_run(113::bigint, 'SELECT public.fn_spot_stock_collect_harvest();', 120000, 'spot-collect-harvest');$cron$);

-- stock_daily_aggregation
DO $$ BEGIN PERFORM cron.unschedule('stock_daily_aggregation'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('stock_daily_aggregation', '30 22 * * *', $cron$SELECT public.fn_aggregate_stock_daily();$cron$);

-- stock-daily-backfill-today
DO $$ BEGIN PERFORM cron.unschedule('stock-daily-backfill-today'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('stock-daily-backfill-today', '15 3 * * *', $cron$SELECT public.fn_aggregate_stock_daily((now() AT TIME ZONE 'America/Sao_Paulo')::date - 1);$cron$);

-- supplier-history-default-partition-alert
DO $$ BEGIN PERFORM cron.unschedule('supplier-history-default-partition-alert'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('supplier-history-default-partition-alert', '15 4 * * *', $cron$DO $do$
DECLARE
  v_count bigint;
BEGIN
  SELECT count(*) INTO v_count FROM public.supplier_products_raw_history_default;
  IF v_count > 0 THEN
    RAISE EXCEPTION 'ALERTA E25: % linha(s) na partição DEFAULT de supplier_products_raw_history — gap de partição futura, risco ao pipeline Bronze', v_count;
  END IF;
END;
$do$;$cron$);

-- supplier-history-partition-maintenance
DO $$ BEGIN PERFORM cron.unschedule('supplier-history-partition-maintenance'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('supplier-history-partition-maintenance', '0 4 * * *', $cron$SELECT public.fn_cron_safe_run(200::bigint, 'SELECT public.fn_ensure_history_partitions(3);', 44000, 'supplier-history-partitions');$cron$);

-- sync-dynamic-collections
DO $$ BEGIN PERFORM cron.unschedule('sync-dynamic-collections'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sync-dynamic-collections', '10 3 * * *', $cron$SELECT fn_sync_dynamic_collections()$cron$);

-- sync-is-new-expires-at
DO $$ BEGIN PERFORM cron.unschedule('sync-is-new-expires-at'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sync-is-new-expires-at', '10 3 * * *', $cron$SELECT fn_sync_is_new_expires_at()$cron$);

-- sync-is-stockout-universal
DO $$ BEGIN PERFORM cron.unschedule('sync-is-stockout-universal'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sync-is-stockout-universal', '0,15,30,45 * * * *', $cron$SELECT public.fn_cron_safe_run(115::bigint, 'SELECT public.fn_sync_is_stockout_all();', 44000, 'sync-is-stockout');$cron$);

-- sync-supplier-timestamps-hourly
DO $$ BEGIN PERFORM cron.unschedule('sync-supplier-timestamps-hourly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('sync-supplier-timestamps-hourly', '57 * * * *', $cron$SELECT public.fn_refresh_supplier_sync_timestamps()$cron$);

-- table-size-history-daily
DO $$ BEGIN PERFORM cron.unschedule('table-size-history-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('table-size-history-daily', '17 3 * * *', $cron$SELECT public.fn_cron_safe_run(
    168::bigint,
    'INSERT INTO ops.table_size_history (schema_name, table_name, total_bytes, live_tup) '
    'SELECT n.nspname, c.relname, pg_total_relation_size(c.oid), c.reltuples::bigint '
    'FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace '
    'WHERE c.relkind IN (''r'',''p'') AND n.nspname = ''public'';',
    45000,
    'table-size-history'
  );$cron$);

-- vacuum-high-dead-tuples
DO $$ BEGIN PERFORM cron.unschedule('vacuum-high-dead-tuples'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('vacuum-high-dead-tuples', '30 4 * * 0', $cron$VACUUM ANALYZE public.mv_product_images_audit, public.mv_stock_rupture_alert, public.stock_snapshots, public.stock_daily_summary$cron$);

-- vacuum-product-variants-weekly
DO $$ BEGIN PERFORM cron.unschedule('vacuum-product-variants-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('vacuum-product-variants-weekly', '8 3 * * 0', $cron$VACUUM ANALYZE public.product_variants$cron$);

-- vacuum-products-weekly
DO $$ BEGIN PERFORM cron.unschedule('vacuum-products-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('vacuum-products-weekly', '3 3 * * 0', $cron$VACUUM ANALYZE public.products$cron$);

-- vacuum-request-rate-limits
DO $$ BEGIN PERFORM cron.unschedule('vacuum-request-rate-limits'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('vacuum-request-rate-limits', '30 3 * * *', $cron$VACUUM ANALYZE public.request_rate_limits$cron$);

-- vacuum-stock-snapshots
DO $$ BEGIN PERFORM cron.unschedule('vacuum-stock-snapshots'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('vacuum-stock-snapshots', '0 3 * * 0', $cron$VACUUM ANALYZE public.stock_snapshots$cron$);

-- video-botcheck-heal
DO $$ BEGIN PERFORM cron.unschedule('video-botcheck-heal'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('video-botcheck-heal', '30 1 * * *', $cron$
  UPDATE video_import_queue
  SET retry_count = 0, status = 'pending', started_at = NULL
  WHERE status = 'error_download'
    AND (last_error ILIKE '%not a bot%' OR last_error ILIKE '%Sign in to confirm%')
$cron$);

-- wraparound-toast-sequence-monitor
DO $$ BEGIN PERFORM cron.unschedule('wraparound-toast-sequence-monitor'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('wraparound-toast-sequence-monitor', '0 6 * * *', $cron$SELECT public.fn_cron_safe_run(
    167::bigint,
    $sql$
    INSERT INTO ops.wraparound_monitor_log (metric, object_name, value_numeric, value_pct, unit, detail)
    SELECT 'xid_age', current_database(), age(datfrozenxid)::numeric,
           round(100.0 * age(datfrozenxid) / 2000000000.0, 4), 'xid',
           jsonb_build_object('datfrozenxid', datfrozenxid)
    FROM pg_database WHERE datname = current_database()
    UNION ALL
    SELECT 'mxid_age', current_database(), mxid_age(datminmxid)::numeric,
           round(100.0 * mxid_age(datminmxid) / 2000000000.0, 4), 'mxid',
           jsonb_build_object('datminmxid', datminmxid)
    FROM pg_database WHERE datname = current_database()
    UNION ALL
    SELECT 'sequence_pct_used', s.schemaname || '.' || s.sequencename,
           COALESCE(s.last_value, 0)::numeric,
           round(100.0 * COALESCE(s.last_value, 0)::numeric / s.max_value::numeric, 4),
           'pct',
           jsonb_build_object('owner_table', c2.relname, 'owner_column', a.attname, 'seq_type', s.data_type)
    FROM pg_sequences s
    JOIN pg_namespace sn ON sn.nspname = s.schemaname
    JOIN pg_class sc ON sc.relname = s.sequencename AND sc.relnamespace = sn.oid
    LEFT JOIN pg_depend d ON d.objid = sc.oid AND d.deptype = 'a'
    LEFT JOIN pg_class c2 ON c2.oid = d.refobjid
    LEFT JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
    WHERE s.data_type IN ('smallint', 'integer')
    UNION ALL
    SELECT 'replication_slot_retained_bytes', slot_name,
           pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::numeric, NULL, 'bytes',
           jsonb_build_object('active', active, 'wal_status', wal_status)
    FROM pg_replication_slots
    UNION ALL
    (SELECT 'toast_pct_of_heap', c.oid::regclass::text,
           pg_relation_size(t.oid)::numeric,
           round(100.0 * pg_relation_size(t.oid) / NULLIF(pg_relation_size(c.oid), 0), 1), 'pct',
           jsonb_build_object('heap_bytes', pg_relation_size(c.oid), 'total_bytes', pg_total_relation_size(c.oid))
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_class t ON t.oid = c.reltoastrelid
    WHERE c.relkind = 'r' AND c.reltoastrelid <> 0
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND pg_relation_size(t.oid) > 1048576
    ORDER BY 4 DESC NULLS LAST
    LIMIT 10);
    $sql$,
    30000,
    'wraparound-monitor'
  );$cron$);

-- xbz-site-scrape
DO $$ BEGIN PERFORM cron.unschedule('xbz-site-scrape'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('xbz-site-scrape', '1,31 1-8 * * *', $cron$SELECT public.fn_cron_safe_run(56::bigint, 'SELECT public.fn_xbz_site_tick(5, 20, 7);', 580000, 'xbz-site-scrape');$cron$);

