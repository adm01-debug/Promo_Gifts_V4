-- Segunda leva das rotinas internas: mais 96 funcoes sem tela passam a ser executadas so pelo servidor.
--
-- Rollback: supabase/rollbacks/20270102146000_rollback.sql
--
-- Continuacao da 20270102145000, com a mesma lista protegida e a mesma verificacao em toda PR. Ficam de fora as que tem tela,
-- politica ou gatilho que as chama com o acesso do usuario, e as que ja conferem a permissao por dentro.
-- O gatilho de fornecedor preferido passa a rodar com a permissao do dono, porque chama uma delas. Reaplicavel.

do $$
begin
  if to_regprocedure('public.fn_lockdown_esteira_rpcs_internas()') is null
     or not exists (select 1 from public.esteira_rpcs_protegidas where motivo = 'rotina interna, sem tela (20270102145000)') then
    raise exception 'aplique antes a 20270102145000';
  end if;
end $$;

alter function public.trg_fn_update_preferred_on_stock_change() security definer;
alter function public.trg_fn_update_preferred_on_stock_change() set search_path = pg_catalog, public, pg_temp;
revoke all on function public.trg_fn_update_preferred_on_stock_change() from public, anon, authenticated;

insert into public.esteira_rpcs_protegidas (assinatura, motivo)
select s, 'rotina interna, sem tela (20270102146000)'
  from unnest(array[
  'public.calculate_seo_score(uuid)',
  'public.check_edge_rate_limit(text,integer,integer)',
  'public.check_mcp_abuse_threshold(uuid,text)',
  'public.classify_xbz_category(jsonb)',
  'public.classify_xbz_category(text)',
  'public.cleanup_expired_step_up_tokens()',
  'public.cleanup_old_login_attempts()',
  'public.cleanup_old_logs(integer)',
  'public.cleanup_old_notifications()',
  'public.cleanup_orphan_step_up_artifacts()',
  'public.cleanup_webhook_logs()',
  'public.confirm_notifications_dispatched(uuid[])',
  'public.detect_geo_violations(integer)',
  'public.e2e_cleanup_check_rate_limit(text,integer,integer)',
  'public.eventos_publicar(text,text,jsonb,jsonb,text,integer)',
  'public.fn_ai_quota_summary()',
  'public.fn_alert_dispatcher_failures()',
  'public.fn_alert_products_without_images()',
  'public.fn_alert_supplier_settings_incomplete()',
  'public.fn_apply_auto_tag_rules(uuid)',
  'public.fn_asia_find_not_found(jsonb)',
  'public.fn_asia_legacy_run_cycle(integer)',
  'public.fn_asia_monitor_variants()',
  'public.fn_asia_run_image_cycle(integer,integer)',
  'public.fn_assert_public_contract()',
  'public.fn_backfill_all_product_tags(integer,boolean,uuid)',
  'public.fn_backfill_asia_properties()',
  'public.fn_bulk_update_image_dimensions(jsonb)',
  'public.fn_category_print_template_category(uuid)',
  'public.fn_category_template_for_product(uuid,uuid)',
  'public.fn_check_rowtype_staleness()',
  'public.fn_color_link_all_suppliers(boolean)',
  'public.fn_compute_and_record_drift(jsonb)',
  'public.fn_detect_recurring_errors_last_hour(integer)',
  'public.fn_enrich_properties_batch(text,integer,boolean)',
  'public.fn_extract_notebook_feature_codes(jsonb,text,text)',
  'public.fn_get_asia_product_dims_for_kit(uuid)',
  'public.fn_get_image_upload_queue(text,integer)',
  'public.fn_get_product_ai_context(uuid)',
  'public.fn_get_spot_feb2026_ids(integer,integer)',
  'public.fn_health_check_gravacao()',
  'public.fn_ingest_asia_hg_batch_debug(jsonb)',
  'public.fn_ingestion_health()',
  'public.fn_is_bulk_import_mode()',
  'public.fn_is_graphic_material(text,text,text,text[],jsonb,boolean)',
  'public.fn_kit_component_library_techniques(uuid)',
  'public.fn_notebook_specs_health()',
  'public.fn_parse_binding_color_code(text)',
  'public.fn_parse_binding_type_code(text,text)',
  'public.fn_parse_cover_material_code(jsonb,text,text)',
  'public.fn_parse_cover_type_code(text,text)',
  'public.fn_parse_paper_color_code(jsonb,text)',
  'public.fn_parse_paper_format(jsonb,text,text,text)',
  'public.fn_parse_paper_ruling(jsonb,text,text)',
  'public.fn_parse_paper_weight(text)',
  'public.fn_parse_sheet_count(text)',
  'public.fn_parse_xbz_ficha_site_batch(text,integer)',
  'public.fn_pipeline_health()',
  'public.fn_pipeline_health_monitor()',
  'public.fn_product_body_material(uuid)',
  'public.fn_rebuild_color_swatches(uuid)',
  'public.fn_resync_product_physical_all()',
  'public.fn_rupture_anomalia_report(numeric)',
  'public.fn_rupture_health_check()',
  'public.fn_save_ai_enrichment_results(uuid,uuid,text,text,text,jsonb,text,boolean,text,integer,integer,integer,jsonb)',
  'public.fn_site_pipeline_health(uuid)',
  'public.fn_sm_pipeline_health()',
  'public.fn_sm_session_check()',
  'public.fn_sm_to_silver(uuid)',
  'public.fn_spot_detect_new_images(integer)',
  'public.fn_spot_enrich_image_colors()',
  'public.fn_spot_eu_diff_get_refs(integer,integer)',
  'public.fn_spot_vimeo_daily_sync(jsonb)',
  'public.fn_sync_dynamic_collections()',
  'public.fn_tag_product_complete(uuid)',
  'public.fn_vacuum_high_dead_tuples()',
  'public.fn_verify_anon_catalog_grants()',
  'public.fn_video_link(uuid,text,text,text,text,text,integer)',
  'public.fn_video_queue_old_uid(uuid)',
  'public.fn_video_sim_export()',
  'public.fn_xbz_ficha_run_batch(integer)',
  'public.fn_xbz_link_images_to_colors(boolean)',
  'public.fn_xbz_run_image_cycle(integer,integer)',
  'public.get_edge_functions_base_url()',
  'public.increment_webhook_stats(uuid,boolean)',
  'public.magazine_cleanup_all()',
  'public.mcp_kv_check_secret(text)',
  'public.ownership_check_orphans()',
  'public.process_notifications_queue(integer)',
  'public.process_supplier_products_batch(uuid,integer)',
  'public.quote_discount_approval_threshold(uuid)',
  'public.record_public_token_failure(text,text,text,text,text,text)',
  'public.refresh_all_materialized_views()',
  'public.send_digest_notification(uuid,uuid[],integer)',
  'public.update_preferred_suppliers(uuid)',
  'public.validate_edge_functions_base_url(text)'
  ]) s
on conflict do nothing;

do $$
declare
  v jsonb := public.fn_lockdown_esteira_rpcs_internas();
begin
  if jsonb_array_length(v -> 'ainda_abertas') > 0 then
    raise exception 'ficou funcao interna aberta: %', v -> 'ainda_abertas';
  end if;
  raise notice 'fechadas %, ausentes %', v -> 'fechadas', v -> 'ausentes';
end $$;
