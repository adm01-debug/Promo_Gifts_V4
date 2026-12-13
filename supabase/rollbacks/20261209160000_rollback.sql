-- Rollback de 20261209160000_write_source_travas_e_pendencia_estoque
-- Devolve: (a) o locked_fields dos produtos liberados (união do valor antigo com o atual, para não perder
-- trava criada depois); (b) o gatilho de captura (só 'pipeline' é automático); (c) as 78 funções sem a marca
-- de origem; (d) fn_spr_before_write da 20261209080000. A tabela public._bkp_locked_fields_20261209 FICA
-- (nada se apaga).

SELECT set_config('app.write_source', 'migration', true);
UPDATE public.products p
   SET locked_fields = COALESCE((SELECT array_agg(f ORDER BY n) FROM (
                           SELECT f, min(n) AS n FROM (
                             SELECT f, n FROM unnest(b.locked_fields_antigo) WITH ORDINALITY u(f, n)
                             UNION ALL
                             SELECT f, 1000 + n FROM unnest(p.locked_fields) WITH ORDINALITY u(f, n)) x
                           GROUP BY f) y), '{}'::text[])
  FROM public._bkp_locked_fields_20261209 b
 WHERE p.id = b.product_id;

SELECT set_config('app.write_source', '', true);

DO $desmarca$
DECLARE n text; r record;
BEGIN
  FOREACH n IN ARRAY ARRAY[
    'fn_asia_stock_fast_sync', 'fn_import_stock_from_spot', 'fn_import_stock_xbz', 'fn_recalculate_all_stock', 'consolidate_variant_stock', 'fn_spot_direct_stock_gold', 'fn_spot_stock_fast_sync', 'fn_sync_is_stockout_all', 'fn_sync_product_stock_cache', 'fn_sync_stock_bronze_to_gold_spot', 'fn_sync_vss_to_variant', 'fn_xbz_stock_fast_sync', 'fn_xbz_stock_fast_sync_v2', 'fn_xbz_stock_fast_sync_v3', 'sincronizar_estoque_spot', 'registrar_entrada_estoque', 'registrar_saida_estoque', 'fn_sm_variant_coherence_guard', 'fn_asia_complete_image_upload', 'fn_asia_complete_image_upload_batch', 'fn_asia_fix_multi_main_images', 'fn_asia_harvest_queue_batch', 'fn_link_cf_image', 'fn_resync_product_image_urls', 'fn_resync_product_media', 'fn_spot_relink_family_images', 'fn_xbz_harvest_image_batch', 'fn_xbz_populate_images_from_site', 'fn_sync_product_images_to_products', 'fn_sync_set_image_url', 'fn_trigger_rebuild_swatches_on_image', 'fn_asia_link_video', 'fn_sm_link_video', 'fn_spot_link_video', 'fn_xbz_link_video', 'fn_sm_populate_videos_from_site', 'fn_xbz_populate_videos_from_site', 'fn_sync_products_videos_cache', 'fn_auto_link_feminine_color', 'fn_auto_link_feminino', 'fn_backfill_feminine_links', 'fn_expire_novelties_with_stats', 'fn_pn_sync_products_is_new', 'fn_populate_all_products_seo', 'fn_populate_novelties_from_supplier', 'fn_propagar_atualizacao_cor', 'fn_reactivate_valid_novelties', 'fn_recalc_has_optional_packaging', 'fn_sync_all_is_new', 'fn_sync_all_product_colors', 'fn_sync_derived_product_flags', 'fn_sync_is_new_expires_at', 'fn_sync_novelty_to_product', 'fn_sync_product_colors_from_variants', 'fn_sync_product_has_sizes', 'fn_sync_product_materials_to_jsonb', 'fn_sync_product_view_count', 'fn_sync_variant_to_product', 'fn_trigger_propagate_category_min', 'fn_propagate_category_min_quantity', 'fn_trigger_rebuild_swatches_on_variant', 'fn_update_all_seo_scores', 'trg_update_is_thermal', 'fn_recalculate_all_sale_prices', 'fn_normalize_product_dimensions', 'fn_update_product_dimensions', 'fn_sync_single_product_dimensions', 'fn_link_asia_colors_from_bronze', 'fn_link_sm_colors_from_title', 'fn_reprocessar_variantes_sem_cor', 'fn_enrich_commercial_xbz', 'fn_sm_site_promote', 'fn_asia_site_promote_to_gold', 'fn_spot_gold_enrich', 'fn_promote_packaging_to_gold', 'fn_save_ai_enrichment_results', 'fn_backfill_product_attributes_safe', 'fn_batch_populate_packing'
  ] LOOP
    FOR r IN SELECT p.oid::regprocedure AS assinatura FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace AND p.proname = n AND p.prokind = 'f' LOOP
      EXECUTE format('ALTER FUNCTION %s RESET app.write_source', r.assinatura);
    END LOOP;
  END LOOP;
END
$desmarca$;

CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_src text := current_setting('app.write_source', true);
  v_campos text[] := ARRAY[
    'name','description','short_description','sku','cost_price','sale_price','suggested_price',
    'primary_image_url','images','ncm_code','weight_g','height_cm','width_cm','length_cm',
    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
    'box_quantity','box_inner_quantity','brand','packing_type','repacking_type','capacities','capacity_ml',
    'min_quantity','stock_quantity','is_active','warranty_months','ipi_rate','engraving_type','colors',
    'category_id','main_category_id'
  ];
  v_campo text;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
BEGIN
  IF TG_OP = 'UPDATE' AND COALESCE(v_src,'ui') <> 'pipeline' THEN
    FOREACH v_campo IN ARRAY v_campos LOOP
      IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
        IF NOT (v_campo = ANY(NEW.locked_fields)) THEN
          NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
        END IF;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_spr_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_clean    jsonb;
  v_hashbase jsonb;
  v_excl     text[];
  v_k        text;
  v_cached   text;
  v_cfg_key  text;
  v_seen_only boolean := false;
BEGIN
  -- ── Normalizar source_channel e imported_at ────────────────────────────
  IF NEW.raw_data ? '_source' AND COALESCE(NEW.source_channel,'') IN ('','n8n','legacy') THEN
    NEW.source_channel := NEW.raw_data->>'_source';
  END IF;
  IF NEW.raw_data ? '_imported_at' AND NEW.imported_at IS NULL THEN
    BEGIN NEW.imported_at := (NEW.raw_data->>'_imported_at')::timestamptz;
    EXCEPTION WHEN others THEN NULL; END;
  END IF;

  -- ── Limpar chaves internas (_*) do raw_data ───────────────────────────
  v_clean := NEW.raw_data;
  FOR v_k IN SELECT k FROM jsonb_object_keys(NEW.raw_data) k WHERE left(k,1) = '_' LOOP
    v_clean := v_clean - v_k;
  END LOOP;
  NEW.raw_data := v_clean;

  -- ── Session-level cache para supplier_settings ────────────────────────
  IF NEW.supplier_id IS NOT NULL THEN
    v_cfg_key := 'app.spr_excl_' || replace(NEW.supplier_id::text, '-', '_');
    BEGIN
      v_cached := current_setting(v_cfg_key);
    EXCEPTION WHEN undefined_object THEN
      v_cached := NULL;
    END;

    -- GUARD (fix_version=2026-12-09_spr_excl_cache_after_rollback): depois de
    -- ROLLBACK (ou de ROLLBACK TO SAVEPOINT) na mesma sessão, o PostgreSQL desfaz o
    -- set_config da transação e deixa a variável DEFINIDA mas VAZIA (''). Vazio
    -- não pode valer como "sem campos excluídos": o hash da XBZ passaria a incluir
    -- o estoque e mudança só de estoque viraria versão nova e status 'pending'.
    -- Por isso vazio/branco = cache perdido -> relê supplier_settings. Lista que de
    -- verdade é vazia grava o marcador '-'. ANTI-REGRESSÃO: NÃO REMOVER.
    IF v_cached IS NULL OR btrim(v_cached) = '' THEN
      SELECT COALESCE(NULLIF(array_to_string(ss.hash_excluded_fields, ','), ''), '-')
      INTO v_cached
      FROM public.supplier_settings ss
      WHERE ss.supplier_id = NEW.supplier_id;
      v_cached := COALESCE(v_cached, '-');
      PERFORM set_config(v_cfg_key, v_cached, false);
    END IF;

    IF v_cached <> '-' THEN
      v_excl := string_to_array(v_cached, ',');
    ELSE
      v_excl := NULL;
    END IF;
  END IF;

  -- ── Calcular content_hash ─────────────────────────────────────────────
  v_hashbase := CASE WHEN v_excl IS NOT NULL AND array_length(v_excl,1) > 0
                     THEN v_clean - v_excl ELSE v_clean END;
  NEW.content_hash := encode(extensions.digest(v_hashbase::text, 'sha256'), 'hex');

  -- ── Short-circuit UPDATE sem mudança real ─────────────────────────────
  IF TG_OP = 'UPDATE'
     AND NEW.content_hash         IS NOT DISTINCT FROM OLD.content_hash
     AND NEW.source_channel       IS NOT DISTINCT FROM OLD.source_channel
     AND NEW.process_errors       IS NOT DISTINCT FROM OLD.process_errors
     AND NEW.status               IS NOT DISTINCT FROM OLD.status
     AND NEW.product_id           IS NOT DISTINCT FROM OLD.product_id
     AND NEW.supplier_id          IS NOT DISTINCT FROM OLD.supplier_id
     -- GUARD (fix_version=2026-12-01_spr_stock_site_changes): UPDATE só de estoque/site
     -- (fora do content_hash) NÃO pode ser descartado. ANTI-REGRESSÃO: NÃO REMOVER.
     AND NEW.stock_data           IS NOT DISTINCT FROM OLD.stock_data
     AND NEW.stock_hash           IS NOT DISTINCT FROM OLD.stock_hash
     AND NEW.stock_status         IS NOT DISTINCT FROM OLD.stock_status
     AND NEW.stock_synced_at      IS NOT DISTINCT FROM OLD.stock_synced_at
     AND NEW.stock_processed_at   IS NOT DISTINCT FROM OLD.stock_processed_at
     AND NEW.site_data            IS NOT DISTINCT FROM OLD.site_data
     AND NEW.site_hash            IS NOT DISTINCT FROM OLD.site_hash
     AND NEW.site_status          IS NOT DISTINCT FROM OLD.site_status
     AND NEW.site_source_url      IS NOT DISTINCT FROM OLD.site_source_url
     AND NEW.site_scraped_at      IS NOT DISTINCT FROM OLD.site_scraped_at
     AND NEW.site_processed_at    IS NOT DISTINCT FROM OLD.site_processed_at
     AND NEW.site_fetch_req_id    IS NOT DISTINCT FROM OLD.site_fetch_req_id
     AND NEW.site_attempts        IS NOT DISTINCT FROM OLD.site_attempts
     AND NEW.site_last_error      IS NOT DISTINCT FROM OLD.site_last_error
     AND NEW.site_enqueued_at     IS NOT DISTINCT FROM OLD.site_enqueued_at
     AND NEW.site_promoted_at     IS NOT DISTINCT FROM OLD.site_promoted_at
     -- GUARD (fix_version=2026-12-09_spr_seen_and_excluded_fields): campo fora do
     -- content_hash (hash_excluded_fields, ex.: estoque XBZ em raw_data) e
     -- supplier_sku também são dado. ANTI-REGRESSÃO: NÃO REMOVER.
     AND NEW.raw_data             IS NOT DISTINCT FROM OLD.raw_data
     AND btrim(NEW.supplier_sku)  IS NOT DISTINCT FROM OLD.supplier_sku
     AND NOT (NEW.product_id IS NOT NULL AND NEW.status = 'pending'::supplier_raw_status)
  THEN
    -- GUARD (fix_version=2026-12-09_spr_seen_and_excluded_fields): reenvio sem
    -- mudança grava o "visto agora" (import_batch_id = lote/execução,
    -- imported_at = visto em), que fn_bronze_mark_absent usa. Não é dado novo:
    -- updated_at fica como estava e não há versão no histórico (content_hash
    -- igual). Só descarta se nem o lote nem o visto-em mudaram.
    -- ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.import_batch_id IS NOT DISTINCT FROM OLD.import_batch_id
       AND NEW.imported_at IS NOT DISTINCT FROM OLD.imported_at THEN
      RETURN NULL;
    END IF;
    v_seen_only := true;
    NEW.raw_data := OLD.raw_data;  -- mesmo valor; reaproveita o TOAST antigo
  END IF;

  -- ── Lógica de INSERT ──────────────────────────────────────────────────
  IF TG_OP = 'INSERT' THEN
    NEW.imported_at := COALESCE(NEW.imported_at, now());
    IF NEW.process_errors IS NOT NULL AND NEW.last_error IS NULL THEN
      NEW.last_error := NEW.process_errors;
    END IF;
  ELSE
    -- ── Lógica de UPDATE ──────────────────────────────────────────────
    -- updated_at = "mudou dado"; o "visto em" é imported_at (ver GUARD acima).
    NEW.updated_at := CASE WHEN v_seen_only THEN OLD.updated_at ELSE now() END;

    IF NEW.process_errors IS DISTINCT FROM OLD.process_errors
       AND NEW.process_errors IS NOT NULL THEN
      NEW.last_error := NEW.process_errors;
      NEW.attempts   := COALESCE(OLD.attempts, 0) + 1;
      IF NEW.status <> 'processed'::supplier_raw_status THEN
        NEW.status := CASE WHEN NEW.attempts >= 5
                           THEN 'quarantined'::supplier_raw_status
                           ELSE 'failed'::supplier_raw_status END;
      END IF;
    END IF;

    -- INVARIANTE 1ª VINCULAÇÃO (fix_version=2026-06-26_status_on_link) — ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL AND OLD.product_id IS NULL
       AND NEW.status IN ('pending'::supplier_raw_status,'processing'::supplier_raw_status)
       AND NEW.process_errors IS NULL THEN
      NEW.status := 'processed'::supplier_raw_status;
    END IF;

    -- RE-LAND GUARD (fix_version=2026-06-26_status_reland_guard) — ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL
       AND NEW.status = 'pending'::supplier_raw_status
       AND NEW.content_hash IS NOT DISTINCT FROM OLD.content_hash
       AND NEW.process_errors IS NULL THEN
      NEW.status := 'processed'::supplier_raw_status;
    END IF;

    IF NEW.status = 'processed'::supplier_raw_status
       AND NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.processed_at := COALESCE(NEW.processed_at, now());
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
