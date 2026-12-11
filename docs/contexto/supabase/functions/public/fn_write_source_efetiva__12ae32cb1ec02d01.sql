CREATE OR REPLACE FUNCTION public.fn_write_source_efetiva()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_src  text := NULLIF(btrim(current_setting('app.write_source', true)), '');
  v_ctx  text;
  v_nome text;
  v_orig text;
  v_mapa jsonb;
BEGIN
  -- set_config explícito (pipeline, migration, ui...) tem prioridade sobre o mapa.
  IF v_src IS NOT NULL THEN
    RETURN v_src;
  END IF;

  GET DIAGNOSTICS v_ctx = PG_CONTEXT;

  -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): função -> origem. Origens válidas: as automáticas de
  -- fn_products_capture_manual_edits. Ver o cabeçalho da migration 20261209160000 (por que não é ALTER FUNCTION SET).
  -- ANTI-REGRESSÃO: NÃO REMOVER; ao incluir função, manter as já listadas.
  v_mapa := '{
    "fn_asia_stock_fast_sync":"sync_estoque", "fn_import_stock_from_spot":"sync_estoque", "fn_import_stock_xbz":"sync_estoque", "fn_recalculate_all_stock":"sync_estoque", "consolidate_variant_stock":"sync_estoque", "fn_spot_direct_stock_gold":"sync_estoque", "fn_spot_stock_fast_sync":"sync_estoque", "fn_sync_is_stockout_all":"sync_estoque", "fn_sync_product_stock_cache":"sync_estoque", "fn_sync_stock_bronze_to_gold_spot":"sync_estoque", "fn_sync_vss_to_variant":"sync_estoque", "fn_xbz_stock_fast_sync":"sync_estoque", "fn_xbz_stock_fast_sync_v2":"sync_estoque", "fn_xbz_stock_fast_sync_v3":"sync_estoque", "sincronizar_estoque_spot":"sync_estoque", "registrar_entrada_estoque":"sync_estoque", "registrar_saida_estoque":"sync_estoque", "fn_sm_variant_coherence_guard":"sync_estoque",
    "fn_asia_complete_image_upload":"sync_imagem", "fn_asia_complete_image_upload_batch":"sync_imagem", "fn_asia_fix_multi_main_images":"sync_imagem", "fn_asia_harvest_queue_batch":"sync_imagem", "fn_link_cf_image":"sync_imagem", "fn_resync_product_image_urls":"sync_imagem", "fn_resync_product_media":"sync_imagem", "fn_spot_relink_family_images":"sync_imagem", "fn_xbz_harvest_image_batch":"sync_imagem", "fn_xbz_populate_images_from_site":"sync_imagem", "fn_sync_product_images_to_products":"sync_imagem", "fn_sync_set_image_url":"sync_imagem", "fn_trigger_rebuild_swatches_on_image":"sync_imagem", "fn_asia_link_video":"sync_imagem", "fn_sm_link_video":"sync_imagem", "fn_spot_link_video":"sync_imagem", "fn_xbz_link_video":"sync_imagem", "fn_sm_populate_videos_from_site":"sync_imagem", "fn_xbz_populate_videos_from_site":"sync_imagem", "fn_sync_products_videos_cache":"sync_imagem",
    "fn_auto_link_feminine_color":"derivado", "fn_auto_link_feminino":"derivado", "fn_backfill_feminine_links":"derivado", "fn_expire_novelties_with_stats":"derivado", "fn_pn_sync_products_is_new":"derivado", "fn_populate_all_products_seo":"derivado", "fn_populate_novelties_from_supplier":"derivado", "fn_propagar_atualizacao_cor":"derivado", "fn_reactivate_valid_novelties":"derivado", "fn_recalc_has_optional_packaging":"derivado", "fn_sync_all_is_new":"derivado", "fn_sync_all_product_colors":"derivado", "fn_sync_derived_product_flags":"derivado", "fn_sync_is_new_expires_at":"derivado", "fn_sync_novelty_to_product":"derivado", "fn_sync_product_colors_from_variants":"derivado", "fn_sync_product_has_sizes":"derivado", "fn_sync_product_materials_to_jsonb":"derivado", "fn_sync_product_view_count":"derivado", "fn_sync_variant_to_product":"derivado", "fn_trigger_propagate_category_min":"derivado", "fn_propagate_category_min_quantity":"derivado", "fn_trigger_rebuild_swatches_on_variant":"derivado", "fn_update_all_seo_scores":"derivado", "trg_update_is_thermal":"derivado", "fn_recalculate_all_sale_prices":"derivado", "fn_normalize_product_dimensions":"derivado", "fn_update_product_dimensions":"derivado", "fn_sync_single_product_dimensions":"derivado", "fn_link_asia_colors_from_bronze":"derivado", "fn_link_sm_colors_from_title":"derivado", "fn_reprocessar_variantes_sem_cor":"derivado",
    "fn_enrich_commercial_xbz":"enriquecimento", "fn_sm_site_promote":"enriquecimento", "fn_asia_site_promote_to_gold":"enriquecimento", "fn_spot_gold_enrich":"enriquecimento", "fn_promote_packaging_to_gold":"enriquecimento", "fn_save_ai_enrichment_results":"enriquecimento", "fn_backfill_product_attributes_safe":"enriquecimento", "fn_batch_populate_packing":"enriquecimento"
  }'::jsonb;

  -- A pilha vem da chamada mais interna para a mais externa; a primeira função mapeada decide.
  -- PL/pgSQL: "PL/pgSQL function nome(args) line N ..." (com "public." se o esquema não estava no search_path);
  -- SQL: "SQL function "nome" statement N".
  FOR v_nome IN
    SELECT m[1]
      FROM regexp_split_to_table(v_ctx, E'\n') WITH ORDINALITY AS l(linha, n)
     CROSS JOIN LATERAL regexp_match(l.linha, '^(?:PL/pgSQL function (?:public\.)?|SQL function ")([a-z0-9_]+)') AS m
     WHERE m IS NOT NULL
     ORDER BY l.n
  LOOP
    v_orig := v_mapa ->> v_nome;
    IF v_orig IS NOT NULL THEN
      RETURN v_orig;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$
