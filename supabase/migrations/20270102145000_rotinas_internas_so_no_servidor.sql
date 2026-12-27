-- Rotinas internas voltam a ser executadas so pelo servidor, como as migrations ja declaravam.
--
-- Rollback: supabase/rollbacks/20270102145000_rollback.sql
--
-- 1) 112 funcoes sem tela entram na lista esteira_rpcs_protegidas (20261214140000), que as fecha agora e de novo sempre que
--    alguem as recriar.
-- 2) Funcao nova deixa de nascer liberada para o usuario logado: quem precisa dela na tela concede na propria migration.
-- 3) integration_credentials volta a leitura por coluna da 20261201050001: a tela le nome, sufixo e datas, nao o valor.
-- 4) scripts/check-internal-functions-closed.mjs confere tudo isto em toda PR e em toda entrada na main.
-- Nenhuma tela, funcao de borda, visao, politica ou gatilho chama estas funcoes com o acesso do usuario. Reaplicavel.

insert into public.esteira_rpcs_protegidas (assinatura, motivo)
select s, 'rotina interna, sem tela (20270102145000)'
  from unnest(array[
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
  ]) s
on conflict do nothing;

alter default privileges for role postgres in schema public revoke execute on functions from authenticated;

revoke select on public.integration_credentials from anon, authenticated;
grant select (
  id, provider, secret_name, description, credential_type, metadata, is_active, expires_at, created_by, created_at,
  updated_at, notes, updated_by, masked_suffix, length
) on public.integration_credentials to authenticated;

do $$
declare
  v jsonb := public.fn_lockdown_esteira_rpcs_internas();
begin
  if jsonb_array_length(v -> 'ainda_abertas') > 0 then
    raise exception 'ficou funcao interna aberta: %', v -> 'ainda_abertas';
  end if;
  raise notice 'fechadas %, ausentes %', v -> 'fechadas', v -> 'ausentes';
end $$;
