-- Rollback de 20270102145000_rotinas_internas_so_no_servidor.sql
-- Reabre exatamente as 112 funcoes que estavam abertas ao usuario logado antes da aplicacao, e so para ele.
--
-- ORDEM INVERSA DAS APLICACOES, SEMPRE. NAO RODA com a 20270103215600 ou a 20270103215900 aplicadas: esta volta devolve
-- regras antigas que reabririam o que aquelas duas encerram. Volte antes, nesta ordem: 20270103215900, 20270103215600,
-- 20270102145100. A checagem abaixo olha o estado do banco, nao o registro, e recusa se alguma ainda estiver aplicada.
do $$
declare
  v_aplicadas text;
begin
  select string_agg(v, ', ' order by v desc) into v_aplicadas from (
    select '20270103215900' v where not has_function_privilege('service_role', 'public.magazine_publish_atomic(uuid)', 'execute')
    union all
    select '20270103215600' where not has_function_privilege('service_role', 'public.get_quote_approval_summary(text)', 'execute')
    union all
    select '20270102145100' where exists (select 1 from public.esteira_rpcs_protegidas where motivo like '%(20270102145100)')
  ) a;
  if v_aplicadas is not null then
    raise exception 'Volta da 20270102145000 recusada: volte antes a(s) %.', v_aplicadas using errcode = '55000';
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.fn_auto_revoke_secdef_public_execute()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  obj            record;
  func_name      text;
  func_args      text;
  is_secdef      boolean;
  is_whitelisted boolean;
BEGIN
  FOR obj IN
    SELECT object_type, schema_name, object_identity, objid
    FROM pg_event_trigger_ddl_commands()
    WHERE object_type IN ('function', 'procedure')
      AND schema_name = 'public'
  LOOP
    SELECT p.prosecdef INTO is_secdef
    FROM pg_proc p WHERE p.oid = obj.objid;
    IF NOT is_secdef THEN CONTINUE; END IF;

    SELECT p.proname, pg_get_function_identity_arguments(p.oid)
    INTO func_name, func_args
    FROM pg_proc p WHERE p.oid = obj.objid;

    is_whitelisted := func_name IN (
      -- Super Filtro (catálogo público)
      'fn_super_filtro', 'fn_super_filtro_facets', 'fn_super_filtro_opcoes',
      'fn_super_filtro_price_range', 'fn_super_filtro_product_ids',
      -- Catálogo e navegação
      'fn_get_all_leaf_categories', 'fn_get_product_intelligence_all',
      'fn_get_category_breadcrumb', 'fn_log_search_analytics',
      'get_promo_sales_ranking', 'get_catalog_bestseller_page',
      'fn_get_catalog_page', 'fn_get_product_detail',
      -- Reposição/análise
      'fn_get_reposicao_listing', 'fn_get_reposicao_metrics',
      'fn_get_recent_restocks', 'fn_get_replenishment_stats',
      -- Pipeline vídeo VPS/n8n
      'fn_video_queue_next', 'fn_xbz_enqueue_videos', 'fn_xbz_link_video',
      'fn_asia_link_video', 'fn_video_link_to_products', 'fn_sm_link_video',
      'fn_spot_enqueue_new_videos', 'fn_spot_enqueue_vimeo_eu', 'fn_spot_link_video',
      'fn_spot_vimeo_daily_sync', 'fn_video_link', 'fn_video_queue_old_uid',
      'fn_video_queue_recover_stuck', 'fn_video_queue_update', 'fn_video_retry_errors',
      'fn_video_set_dimensions', 'fn_video_sim_export', 'fn_video_sim_upsert',
      -- Edge functions via anon key
      'fn_check_login_allowed', 'fn_bulk_update_image_dimensions', 'fn_cf_audit_ingest',
      'fn_save_ai_enrichment_results', 'fn_dequeue_ai_enrichment', 'fn_enqueue_ai_enrichment',
      -- MCP KV
      'mcp_kv_get', 'mcp_kv_set', 'mcp_kv_try_lock',
      -- Auth pública
      'submit_quote_response', 'get_quote_token_by_value', 'check_login_rate_limit',
      -- Revista: link por cliente (2026-12-13) — abertura e progresso públicos
      'magazine_recipient_open', 'magazine_recipient_progress',
      -- "Esqueci a senha" (2026-12-15): a tela de login chama sem sessão
      'request_password_reset',
      -- Color matching
      'fn_match_canonical_color',
      -- *** FAVORITOS — adicionados 2026-06-22 ***
      'get_favorite_list_counts',   -- DEFAULT NULL::uuid; serve calls com e sem _user_id
      'ensure_default_favorite_list',
      -- Meta
      'fn_auto_revoke_secdef_public_execute',
      'fn_revoke_view_write_grants_on_create',
      'audit_security_definer_acl',
      'fn_get_edge_functions_base_url',
      'get_edge_functions_base_url',
      'get_edge_anon_key',
      'get_edge_function_secret'
    );

    IF NOT is_whitelisted THEN
      BEGIN
        IF func_args IS NOT NULL AND func_args != '' THEN
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
            func_name, func_args
          );
        ELSE
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I() FROM PUBLIC, anon',
            func_name
          );
        END IF;
        RAISE NOTICE 'evt_auto_revoke_secdef: revoked EXECUTE on %.%(%) from PUBLIC, anon',
          'public', func_name, COALESCE(func_args, '');
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'evt_auto_revoke_secdef: could not revoke on %.%(%): %',
          'public', func_name, COALESCE(func_args, ''), SQLERRM;
      END;
    END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_lockdown_esteira_rpcs_internas()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r            record;
  v_oid        regprocedure;
  v_fechadas   integer := 0;
  v_ausentes   text[] := '{}';
  v_abertas    text[] := '{}';
BEGIN
  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    IF v_oid IS NULL THEN
      v_ausentes := v_ausentes || r.assinatura;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_oid);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_oid);
    v_fechadas := v_fechadas + 1;
  END LOOP;

  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    CONTINUE WHEN v_oid IS NULL;
    IF has_function_privilege('authenticated', v_oid, 'EXECUTE')
       OR has_function_privilege('anon', v_oid, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      v_abertas := v_abertas || r.assinatura;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'fechadas', v_fechadas,
    'ausentes', to_jsonb(v_ausentes),
    'ainda_abertas', to_jsonb(v_abertas)
  );
END $function$;

delete from public.esteira_rpcs_protegidas where motivo = 'rotina interna, sem tela (20270102145000)';
do $$
declare
  s text;
begin
  foreach s in array array[
  'public.assert_quote_discount_integrity(uuid)',
  'public.auto_revoke_orphan_full_keys(text)',
  'public.check_auth_config_status()',
  'public.check_webhook_dedup(uuid,text,integer)',
  'public.clean_old_rate_limits()',
  'public.cleanup_discount_test_data()',
  'public.cleanup_expired_novelties()',
  'public.fn_analyze_dictionaries()',
  'public.fn_anon_access_audit()',
  'public.fn_apply_print_profiles(integer,boolean)',
  'public.fn_asia_complete_image_upload(uuid,text,text,text,integer,integer)',
  'public.fn_asia_complete_image_upload_batch(jsonb)',
  'public.fn_asia_fix_multi_main_images()',
  'public.fn_asia_harvest_queue_batch()',
  'public.fn_asia_link_video(uuid,text,text,text,text,text,integer)',
  'public.fn_asia_site_promote_to_gold(integer,boolean)',
  'public.fn_auto_revoke_secdef_public_execute()',
  'public.fn_dequeue_ai_enrichment(integer,text,text)',
  'public.fn_dryrun_standardize_supplier(uuid,integer)',
  'public.fn_enqueue_ai_enrichment(text,uuid,integer,integer,boolean)',
  'public.fn_ensure_history_partitions(integer)',
  'public.fn_expire_novelties_with_stats()',
  'public.fn_extract_dimensions_from_text(uuid,text,jsonb,numeric)',
  'public.fn_image_freshness_watchdog(integer)',
  'public.fn_ingest_bronze_batch(text,text,uuid,jsonb)',
  'public.fn_kit_auto_promote_approved()',
  'public.fn_link_asia_colors_from_bronze()',
  'public.fn_link_cf_image(uuid,text,text,uuid,boolean)',
  'public.fn_link_sm_colors_from_title()',
  'public.fn_notify_user(uuid,text,text,text,text,text,jsonb)',
  'public.fn_padronizacao_decidir_categoria(uuid)',
  'public.fn_padronizacao_decidir_material(uuid)',
  'public.fn_padronizacao_decidir_tecnica(uuid)',
  'public.fn_populate_all_products_seo(uuid,boolean)',
  'public.fn_populate_novelties_from_supplier()',
  'public.fn_process_raw_v2(uuid,integer,boolean)',
  'public.fn_product_images_health_check()',
  'public.fn_promote_kit_component_padronizacao(uuid)',
  'public.fn_promote_padronizacao(uuid)',
  'public.fn_reactivate_valid_novelties()',
  'public.fn_recalc_has_optional_packaging(uuid)',
  'public.fn_resolve_supplier(text)',
  'public.fn_resync_product_image_urls(uuid[],boolean)',
  'public.fn_resync_product_media(uuid[])',
  'public.fn_revoke_view_write_grants_on_create()',
  'public.fn_run_pipeline_health_check()',
  'public.fn_run_schema_drift_check()',
  'public.fn_site_promote_to_gold(uuid,integer,boolean)',
  'public.fn_sm_link_video(uuid,text,text,text,text,text,integer)',
  'public.fn_sm_populate_videos_from_site(uuid)',
  'public.fn_sm_site_collect(integer)',
  'public.fn_sm_site_tick(integer,integer,integer,boolean)',
  'public.fn_sm_variant_coherence_guard()',
  'public.fn_spot_customization_promote_tick(uuid)',
  'public.fn_spot_direct_stock_gold(jsonb)',
  'public.fn_spot_enqueue_new_videos()',
  'public.fn_spot_enqueue_vimeo_eu(jsonb)',
  'public.fn_spot_fix_materials(uuid,text)',
  'public.fn_spot_gold_enrich(uuid,text)',
  'public.fn_spot_health_check()',
  'public.fn_spot_link_video(uuid,text,text,text,text,text,integer)',
  'public.fn_spot_process_batch(integer,integer)',
  'public.fn_spot_process_ref(text)',
  'public.fn_spot_relink_family_images()',
  'public.fn_spot_silver_enrich(uuid,text)',
  'public.fn_spot_stock_fast_sync()',
  'public.fn_standardize_kit_component(uuid)',
  'public.fn_sync_all_is_new()',
  'public.fn_sync_derived_product_flags()',
  'public.fn_sync_is_new_expires_at()',
  'public.fn_sync_is_stockout_all()',
  'public.fn_sync_products_videos_cache(uuid,boolean)',
  'public.fn_sync_stock_bronze_to_gold_spot()',
  'public.fn_update_all_seo_scores(boolean,uuid)',
  'public.fn_video_link_to_products(uuid)',
  'public.fn_video_queue_next(text)',
  'public.fn_video_queue_recover_stuck()',
  'public.fn_video_queue_update(uuid,text,text,text,text,text,integer,bigint,text)',
  'public.fn_video_retry_errors(text,boolean)',
  'public.fn_video_set_dimensions(text,integer,integer,bigint)',
  'public.fn_video_sim_upsert(jsonb)',
  'public.fn_xbz_enqueue_videos()',
  'public.fn_xbz_harvest_image_batch()',
  'public.fn_xbz_link_video(uuid,text,text,text,text,text,integer)',
  'public.fn_xbz_populate_images_from_site(uuid,boolean)',
  'public.fn_xbz_populate_videos_from_site(uuid)',
  'public.fn_xbz_stock_fast_sync(uuid)',
  'public.fn_xbz_stock_fast_sync_v2(uuid,jsonb)',
  'public.get_public_schema_signatures()',
  'public.get_quote_token_public(text)',
  'public.magazine_add_items_atomic(uuid,timestamp with time zone,jsonb)',
  'public.magazine_auto_archive_stale_drafts(integer)',
  'public.magazine_duplicate_atomic(uuid,text)',
  'public.magazine_ensure_view_event_partitions(integer)',
  'public.magazine_lock_v2(uuid,bigint,boolean)',
  'public.magazine_publish_atomic(uuid)',
  'public.magazine_remove_items_atomic(uuid,timestamp with time zone,uuid[])',
  'public.magazine_reorder_items_atomic(uuid,timestamp with time zone,uuid[])',
  'public.magazine_update_metadata_atomic(uuid,timestamp with time zone,jsonb)',
  'public.magazine_validate_page_order_v2(uuid,jsonb)',
  'public.mark_quote_approval_viewed(text)',
  'public.mcp_kv_set(text,text,jsonb)',
  'public.mcp_kv_try_lock(text,text,integer)',
  'public.process_supplier_product(uuid,jsonb,text)',
  'public.registrar_entrada_estoque(character varying,integer,numeric,character varying,character varying,text,uuid)',
  'public.registrar_saida_estoque(character varying,integer,character varying,character varying,text,uuid,boolean)',
  'public.reset_mockup_credit_limits()',
  'public.seed_discount_test_users()',
  'public.sincronizar_estoque_spot(jsonb,uuid)',
  'public.start_step_up_challenge(text,text)',
  'public.verify_step_up_password(uuid,text)',
  'public.zapp_catalog_stats()'
  ] loop
    if to_regprocedure(s) is not null then
      execute format('grant execute on function %s to authenticated', to_regprocedure(s));
    end if;
  end loop;
end $$;
alter default privileges for role postgres in schema public grant execute on functions to authenticated;
grant select on public.integration_credentials to authenticated;
