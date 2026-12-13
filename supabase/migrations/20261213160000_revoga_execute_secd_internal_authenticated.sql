-- ============================================================
-- Auditoria SECURITY DEFINER (anexo A linha 72): fecha o EXECUTE que
-- `authenticated` herdou para 193 rotinas internas que escrevem dados.
-- ============================================================
-- CAUSA: no Postgres, funcao nova nasce com EXECUTE para PUBLIC; `anon` e
--   `authenticated` herdam de PUBLIC. Os gates do repo ja cobrem
--   - search_path explicito (check-secdef-search-path-safety.mjs),
--   - hardening de migration nova (check-security-definer-hardening.mjs),
--   - drift de SECURITY DEFINER executavel por `anon`
--     (check-secdef-anon-drift.mjs + .security/secdef-anon-allowlist.json),
--   - auditoria live de proconfig (check-security-definer-audit.mjs),
--   mas nenhum deles olha para `authenticated`: qualquer usuario logado
--   (ou token de vendedor comprometido) podia chamar rotina de manutencao e
--   escrita interna com privilegios do OWNER, driblando RLS.
--
-- MEDIDO em producao (doufsxqlfjyuvxuezpln, 2026-12-13):
--   707 funcoes SECURITY DEFINER em public
--   691 executaveis por authenticated, 5 por anon (as 5 sao intencionais:
--     fn_super_filtro*, fn_super_filtro_facets, fn_super_filtro_price_range,
--     check_login_rate_limit e submit_quote_response por token)
--   329 delas escrevem (INSERT/UPDATE/DELETE/DDL) sem checar auth.uid() nem
--     papel; 0 tem search_path ausente
--   298 dessas 329 nao tem nenhum chamador .rpc() no repo
--   276 tambem nao sao citadas em src/ nem em supabase/functions/
--     (ignorando o types.ts gerado)
--   destas 276, 83 sao chamadas por funcao SECURITY INVOKER ou por view e
--     ficam de fora (revogar quebraria trigger/leitura)
--   => 193 rotinas livres para revogar sem tocar em nada que roda
--   Confirmações de seguranca: 0 das 193 aparece em pg_policies (policy roda
--   como o usuario atual); 68 das 276 sao usadas por pg_cron (roda como
--   postgres); 119 sao chamadas por outras funcoes SECURITY DEFINER (rodam
--   como o owner) ? todas seguem funcionando apos o revoke.
--
-- FIX: revoga EXECUTE de PUBLIC/anon/authenticated nas 193 e re-concede a
--   service_role (edges e cron). Registra cada uma em
--   public.secd_execute_revoked para auditoria e rollback.
--
-- Rollback: supabase/rollbacks/20261213160000_rollback.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS public.secd_execute_revoked (
  nome        text PRIMARY KEY,
  revogado_em timestamptz NOT NULL DEFAULT now(),
  motivo      text NOT NULL DEFAULT 'rotina interna sem chamador: EXECUTE herdado de PUBLIC para authenticated'
);

ALTER TABLE public.secd_execute_revoked ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.secd_execute_revoked FROM anon, authenticated;
GRANT SELECT ON public.secd_execute_revoked TO service_role;

COMMENT ON TABLE public.secd_execute_revoked IS
  'Funcoes SECURITY DEFINER cujo EXECUTE foi revogado de anon/authenticated (anexo A linha 72). Rollback re-concede e apaga as linhas.';

DO $$
DECLARE
  v_nomes text[] := ARRAY[
    'audit_rls_coverage',
    'auto_assign_user_to_promo_brindes',
    'auto_block_extreme_offenders',
    'charge_mockup_credits_for_job',
    'classify_product_origin',
    'cleanup_expired_collection_trash',
    'cleanup_expired_edge_rate_limits',
    'cleanup_expired_favorite_trash',
    'cleanup_expired_public_comparisons',
    'cleanup_expired_step_up',
    'cleanup_expired_webhook_request_nonces',
    'cleanup_rate_limits',
    'cleanup_security_logs',
    'cleanup_stale_webhook_locks',
    'cleanup_user_search_history',
    'expire_stale_password_reset_requests',
    'fn_aggregate_stock_daily',
    'fn_alerta_estoque_fornecedor_parado',
    'fn_alerta_estoque_spot_parado',
    'fn_anon_insert_rate_guard',
    'fn_apply_supplier_flag_tags',
    'fn_asia_dispatch_queue_batch',
    'fn_asia_enqueue_primary_url_images',
    'fn_asia_enqueue_videos',
    'fn_asia_import_youtube_videos',
    'fn_asia_legacy_dispatch_batch',
    'fn_asia_legacy_harvest_batch',
    'fn_asia_mark_upload_error',
    'fn_asia_populate_image_queue',
    'fn_asia_recover_stale_queue',
    'fn_audit_and_fix_grants',
    'fn_audit_gravacao_changes',
    'fn_auto_assign_org_on_profile',
    'fn_auto_similarity_groups_v2',
    'fn_auto_similarity_groups_v3',
    'fn_autolink_canonical_on_content_hash',
    'fn_autopromote_primary_on_deactivation',
    'fn_backfill_is_thermal',
    'fn_backfill_queue_reap_stuck',
    'fn_capture_connection_snapshot',
    'fn_capture_schema_baseline',
    'fn_capture_stock_snapshot',
    'fn_cascade_deactivate_vss',
    'fn_cascade_product_deactivation',
    'fn_cf_collect_sm_legacy_harvest',
    'fn_cf_recon_collect',
    'fn_cf_recon_dispatch',
    'fn_cf_sm_legacy_insert_batch',
    'fn_check_preco_minimo_faixa',
    'fn_check_schema_signature_drift',
    'fn_cleanup_ai_queue_on_product_deactivate',
    'fn_cleanup_log_tables',
    'fn_cleanup_webhook_dispatcher_log',
    'fn_cron_watchdog',
    'fn_decompose_kit_from_ficha',
    'fn_derive_similarity_pairs_on_insert',
    'fn_dryrun_raw_v2',
    'fn_enrich_asia_components_batch',
    'fn_enrich_kits_daily',
    'fn_enrich_pen_categories',
    'fn_ensure_seller_discount_limit',
    'fn_expire_novelties',
    'fn_expire_overdue_quotes',
    'fn_extract_item_dims_xbz_from_bronze',
    'fn_extract_kit_dims_from_somarcas_bronze',
    'fn_extract_kit_dims_from_spot_bronze',
    'fn_extract_kit_dims_from_xbz_bronze',
    'fn_extract_pkg_dims_from_bronze',
    'fn_fetch_xbz_ficha',
    'fn_generate_market_insights_cache',
    'fn_generated_mockups_ensure_job',
    'fn_grant_default_role_on_profile',
    'fn_handle_canonical_root_soft_delete',
    'fn_handle_new_user',
    'fn_ingest_asia_api_batch',
    'fn_ingest_asia_hg_batch',
    'fn_ingest_asia_hg_debug_sample',
    'fn_ingest_colors_batch',
    'fn_ingest_customization_options_batch',
    'fn_ingestion_run_close',
    'fn_ingestion_run_open',
    'fn_kit_auto_approve_high_confidence',
    'fn_kit_from_ficha',
    'fn_kit_material_quick_propagate',
    'fn_kit_sync_personalization_notes',
    'fn_mockup_credits_ensure_account',
    'fn_parse_ficha_tecnica_text',
    'fn_parse_kit_page_dimensions',
    'fn_pbd_project_intelligence_settings',
    'fn_pipeline_promote_tick',
    'fn_process_all_kit_component_enrichments',
    'fn_process_webhook_outbox_batch',
    'fn_product_publication_hold_on_insert',
    'fn_product_publication_release',
    'fn_products_vincular_padronizacao',
    'fn_promote_customization_to_gold',
    'fn_promote_kit_ficha_staging',
    'fn_promote_notebook_specs',
    'fn_purge_expired_restock_dates',
    'fn_purge_old_stock_snapshots',
    'fn_qa_alert_on_activate_without_image',
    'fn_qip_propagate_to_quote_items',
    'fn_rebuild_category_ancestors',
    'fn_reconcile_category_products_count',
    'fn_reconcile_stock_gold',
    'fn_refresh_kit_component_variant_skus',
    'fn_refresh_supplier_sync_timestamps',
    'fn_remove_similarity_pairs_on_delete',
    'fn_repair_canonical_chains',
    'fn_reposicao_backfill_today',
    'fn_resync_all_category_counts',
    'fn_revoke_truncate_public',
    'fn_sm_category_collect',
    'fn_sm_category_enqueue',
    'fn_sm_category_seed',
    'fn_sm_enqueue_videos',
    'fn_sm_populate_colors',
    'fn_sm_promote_videos_from_site',
    'fn_sm_site_enqueue',
    'fn_sm_stock_guard',
    'fn_sm_url_discover_collect',
    'fn_sm_url_discover_via_search',
    'fn_sm_url_map_build',
    'fn_sm_url_map_from_site_urls',
    'fn_snapshot_medallion_coverage',
    'fn_spot_customization_prices_to_gold',
    'fn_spot_direct_prices_gold',
    'fn_spot_ingest_stocks_to_bronze',
    'fn_spot_print_positions',
    'fn_spot_reconcile_variant_to_legacy',
    'fn_spot_stock_collect_dispatch',
    'fn_spot_variant_repl_enrich',
    'fn_spr_requeue_failed',
    'fn_supplier_freshness_check',
    'fn_sync_asia_colors',
    'fn_sync_backfill_queue_on_pi_fill',
    'fn_sync_dispatcher_log_from_net',
    'fn_sync_local_drift_to_schema_drift_log',
    'fn_sync_main_category_from_pca',
    'fn_sync_pat_on_product_status_change',
    'fn_sync_product_ai_on_change',
    'fn_sync_product_deactivation_to_similarity',
    'fn_sync_product_fiscal_on_change',
    'fn_sync_product_images_on_product_deactivate',
    'fn_sync_product_novelties',
    'fn_sync_product_physical_from_products',
    'fn_sync_product_seo_on_change',
    'fn_sync_product_supply_on_change',
    'fn_sync_profile_role_from_user_roles',
    'fn_sync_sku_promo',
    'fn_sync_stock_bronze_to_gold',
    'fn_toggle_group_similarity_pairs',
    'fn_trg_sync_category_assignment',
    'fn_trigger_schema_drift_fetch',
    'fn_update_image_dimensions',
    'fn_update_supplier_last_sync',
    'fn_upsert_asia_wp_batch',
    'fn_upsert_stock_to_bronze',
    'fn_upsert_stocks_bulk_spot',
    'fn_xbz_dispatch_image_batch',
    'fn_xbz_enrich_stock_batch',
    'fn_xbz_recover_stale',
    'limit_recently_viewed_items',
    'log_mcp_key_changes',
    'magazine_cleanup_orphan_state',
    'magazine_cleanup_view_events',
    'magazine_rollup_view_counts',
    'maintain_webhook_metrics',
    'move_collection_item_to_trash',
    'move_favorite_to_trash',
    'notify_hardening_regression',
    'notify_new_order',
    'notify_quote_client_response',
    'notify_quote_status_change',
    'permanent_delete_record',
    'process_spot_products',
    'purge_edge_invocations_old',
    'purge_expired_security_data',
    'purge_favorite_trash_old',
    'purge_old_audit_logs',
    'purge_old_crm_callback_events',
    'reconcile_cf_image_status',
    'record_schema_drift_result',
    'restore_record',
    'snapshot_hardening_status',
    'soft_delete_record',
    'sync_quote_discount_approval',
    'sync_user_org_to_org_members',
    'trg_auto_revoke_mcp_on_role_loss',
    'trg_fn_update_tag_usage_count',
    'trim_connection_test_history',
    'update_company_fields'
  ];
  v_nome   text;
  v_fn     record;
  v_qtd    int := 0;
  v_total  int := 0;
BEGIN
  FOREACH v_nome IN ARRAY v_nomes LOOP
    v_qtd := 0;
    FOR v_fn IN
      SELECT p.oid
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = v_nome
         AND p.prosecdef
    LOOP
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn.oid::regprocedure);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn.oid::regprocedure);
      v_qtd := v_qtd + 1;
    END LOOP;

    IF v_qtd > 0 THEN
      INSERT INTO public.secd_execute_revoked (nome) VALUES (v_nome)
      ON CONFLICT (nome) DO UPDATE SET revogado_em = now();
      v_total := v_total + 1;
    ELSE
      RAISE NOTICE 'secd revoke: % nao encontrada como SECURITY DEFINER em public', v_nome;
    END IF;
  END LOOP;

  RAISE NOTICE 'secd revoke: % nome(s) revogado(s) de anon/authenticated', v_total;
END $$;

-- Pos-condicao: nenhuma das 193 continua executavel por authenticated.
DO $$
DECLARE
  v_pendentes int;
BEGIN
  SELECT count(*) INTO v_pendentes
    FROM public.secd_execute_revoked r
    JOIN pg_proc p ON p.proname = r.nome
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.prosecdef
     AND has_function_privilege('authenticated', p.oid, 'EXECUTE');
  IF v_pendentes > 0 THEN
    RAISE EXCEPTION 'secd revoke: % funcao(oes) ainda executavel(is) por authenticated', v_pendentes;
  END IF;
END $$;
