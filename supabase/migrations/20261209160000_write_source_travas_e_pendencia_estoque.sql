-- Migration: 20261209160000_write_source_travas_e_pendencia_estoque
-- Pacote F3.1 (doc 17, causa de fundo "write_source"). Nasce da branch da PR #4671 (que carrega a #4667,
-- mesmo gatilho fn_spr_before_write); aplicar DEPOIS da 20261209040000 e da 20261209080000.
--
-- (1) fn_products_capture_manual_edits (gatilho trg_aa_capture_manual_edits em products) tratava como edição
--     humana toda escrita sem app.write_source = 'pipeline'. Rotinas automáticas (estoque XBZ/Spot/Asia, imagem,
--     caches derivados, enriquecimento) não marcam a origem, então a primeira escrita virava trava falsa em
--     locked_fields (ex.: stock_quantity). Agora a escrita é automática quando app.write_source é uma das origens
--     conhecidas: pipeline, pipeline_stock, pipeline_cleanup, reconcile, migration, sync_estoque, sync_imagem,
--     derivado, enriquecimento. Ausente, vazia, 'ui' ou qualquer valor desconhecido continua valendo como edição
--     humana (na dúvida, trava).
--
-- (2) 78 funções que escrevem em products/product_variants sem marcar a origem passam a ter a origem declarada
--     num mapa função -> origem, dentro de public.fn_write_source_efetiva(). Quando app.write_source está vazio, a
--     função descobre a origem pela pilha de chamadas (GET DIAGNOSTICS ... PG_CONTEXT): vale a origem da função mapeada
--     mais interna que está na pilha, ou seja, só durante a chamada dela. set_config('app.write_source', ...) explícito
--     continua tendo prioridade. Não usa ALTER FUNCTION ... SET app.write_source: em produção a migration roda como
--     `postgres`, que não é superusuário, e ALTER FUNCTION SET de parâmetro customizado exige superusuário (ou GRANT SET
--     ON PARAMETER): "42501 permission denied to set parameter app.write_source" (comprovado em produção em 10/12).
--     Nenhum corpo de função é tocado (não conflita com a captura de corpos da #4676) e um CREATE OR REPLACE posterior
--     de uma função mapeada NÃO perde a marca (o mapa fica em fn_write_source_efetiva). Para incluir uma função nova:
--     CREATE OR REPLACE de fn_write_source_efetiva com a entrada a mais. Funções de ação humana (deactivate_products,
--     fn_approve_product_deactivation, soft_delete_product, restore_product, insert_or_update_product, fn_kit_from_ficha,
--     classify_product_origin) e de categoria (fn_backfill_product_categories, reprocess_all_products,
--     fn_sync_main_category_from_pca) ficam FORA do mapa, de propósito (continuam travando). Funções que já marcavam
--     (fn_promote_*, fn_recalcular_markup, fn_reconcile_stock_gold, fn_sm_stock_guard...) ficam como estão.
--     Quem lê a origem (fn_products_capture_manual_edits aqui e a versão da 20261209170000) chama fn_write_source_efetiva().
-- (2) 78 funções que escrevem em products/product_variants sem marcar a origem passam a declará-la com
--     ALTER FUNCTION ... SET app.write_source = '<origem>' (vale só durante a chamada da função e volta ao valor
--     anterior na saída; não mexe no corpo, por isso não conflita com a captura de corpos da #4676, que roda antes
--     desta). ATENÇÃO: um CREATE OR REPLACE posterior de uma dessas funções, sem o SET, tira a marca. Funções de
--     ação humana (deactivate_products, fn_approve_product_deactivation, soft_delete_product, restore_product,
--     insert_or_update_product, fn_kit_from_ficha, classify_product_origin) e de categoria (fn_backfill_product_categories,
--     reprocess_all_products, fn_sync_main_category_from_pca) ficam SEM marca, de propósito (continuam travando).
--     Funções que já marcavam (fn_promote_*, fn_recalcular_markup, fn_reconcile_stock_gold, fn_sm_stock_guard...) ficam como estão.
--
-- (3) Recalcula locked_fields dos produtos ativos. Não existe trilha de edição humana de produto (audit_log tem
--     0 linhas, admin_audit_log não tem recurso de produto, price_history.changed_by é sempre NULL; conferido na
--     cópia de 02/12 e em produção). Critério: a trava só protege quando o valor atual DIFERE da fonte automática.
--     Sai a trava de campo cujo valor atual é igual à fonte automática (Prata: produtos_padronizacao, para nome,
--     descrições, custo, medidas, caixa, capacidades, embalagem, NCM e gravação; tabelas filhas para os caches
--     stock_quantity, colors, images e primary_image_url). Todo o resto fica travado e é contado como duvidoso:
--     valor diferente da fonte, campos sem fonte (sale_price) e categoria (category_id, main_category_id: a tabela
--     de categorias do produto espelha a escolha, então a igualdade não prova nada; as categorias travadas, que a
--     #4681 marca como 'humano' na Prata, não são tocadas). Nada é apagado: o valor antigo vai para
--     public._bkp_locked_fields_20261209.
--
-- (4) fn_spr_before_write: o RE-LAND GUARD devolvia 'pending' para 'processed' sempre que o hash não mudava,
--     inclusive quando a linha já estava 'pending' por mudança de cadastro e chegava só estoque (UPDATE de
--     stock_data repete o status). A pendência de padronização sumia. Agora o guard só age quando o gravador
--     acabou de pôr 'pending' (OLD.status era outro). Resto da função idêntico ao da 20261209080000.
--
-- Rollback: supabase/rollbacks/20261209160000_rollback.sql

-- ── (2a) origem efetiva da escrita: app.write_source ou, se vazio, a função de origem na pilha ──
-- SECURITY INVOKER de propósito: só lê app.write_source e a pilha da própria sessão, não acessa tabela nem dado.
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
$function$;

COMMENT ON FUNCTION public.fn_write_source_efetiva() IS
  'Origem da escrita: app.write_source se preenchido; senão a origem da função automática mais interna na pilha (mapa interno); senão NULL (= edição humana). Usada por fn_products_capture_manual_edits.';

-- ── (1) gatilho de captura de edição manual ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_products_capture_manual_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_src text;
  v_src text := NULLIF(btrim(current_setting('app.write_source', true)), '');
  -- GUARD (fix_version=2026-12-09_write_source_origens): origens automáticas conhecidas. Qualquer outro valor,
  -- inclusive ausente e 'ui', conta como edição humana. ANTI-REGRESSÃO: NÃO REMOVER.
  v_automaticas CONSTANT text[] := ARRAY[
    'pipeline','pipeline_stock','pipeline_cleanup','reconcile','migration',
    'sync_estoque','sync_imagem','derivado','enriquecimento'
  ];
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
  IF TG_OP = 'UPDATE' THEN
    -- GUARD (fix_version=2026-12-10_write_source_pela_pilha): origem = app.write_source ou, se vazio, a função
    -- automática mapeada na pilha de chamadas. ANTI-REGRESSÃO: NÃO REMOVER.
    v_src := public.fn_write_source_efetiva();
    IF NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
      FOREACH v_campo IN ARRAY v_campos LOOP
        IF (v_old -> v_campo) IS DISTINCT FROM (v_new -> v_campo) THEN
          IF NOT (v_campo = ANY(NEW.locked_fields)) THEN
            NEW.locked_fields := array_append(NEW.locked_fields, v_campo);
          END IF;
        END IF;
      END LOOP;
    END IF;
  IF TG_OP = 'UPDATE' AND NOT (COALESCE(v_src, 'ui') = ANY (v_automaticas)) THEN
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

-- ── (2) rotinas automáticas declaram a origem ───────────────────────────────
DO $marca$
DECLARE
  g record; n text; r record; v_total int := 0; v_ausentes text[] := '{}';
BEGIN
  FOR g IN SELECT * FROM (VALUES
    ('sync_estoque', ARRAY['fn_asia_stock_fast_sync', 'fn_import_stock_from_spot', 'fn_import_stock_xbz', 'fn_recalculate_all_stock', 'consolidate_variant_stock', 'fn_spot_direct_stock_gold', 'fn_spot_stock_fast_sync', 'fn_sync_is_stockout_all', 'fn_sync_product_stock_cache', 'fn_sync_stock_bronze_to_gold_spot', 'fn_sync_vss_to_variant', 'fn_xbz_stock_fast_sync', 'fn_xbz_stock_fast_sync_v2', 'fn_xbz_stock_fast_sync_v3', 'sincronizar_estoque_spot', 'registrar_entrada_estoque', 'registrar_saida_estoque', 'fn_sm_variant_coherence_guard']),
    ('sync_imagem', ARRAY['fn_asia_complete_image_upload', 'fn_asia_complete_image_upload_batch', 'fn_asia_fix_multi_main_images', 'fn_asia_harvest_queue_batch', 'fn_link_cf_image', 'fn_resync_product_image_urls', 'fn_resync_product_media', 'fn_spot_relink_family_images', 'fn_xbz_harvest_image_batch', 'fn_xbz_populate_images_from_site', 'fn_sync_product_images_to_products', 'fn_sync_set_image_url', 'fn_trigger_rebuild_swatches_on_image', 'fn_asia_link_video', 'fn_sm_link_video', 'fn_spot_link_video', 'fn_xbz_link_video', 'fn_sm_populate_videos_from_site', 'fn_xbz_populate_videos_from_site', 'fn_sync_products_videos_cache']),
    ('derivado', ARRAY['fn_auto_link_feminine_color', 'fn_auto_link_feminino', 'fn_backfill_feminine_links', 'fn_expire_novelties_with_stats', 'fn_pn_sync_products_is_new', 'fn_populate_all_products_seo', 'fn_populate_novelties_from_supplier', 'fn_propagar_atualizacao_cor', 'fn_reactivate_valid_novelties', 'fn_recalc_has_optional_packaging', 'fn_sync_all_is_new', 'fn_sync_all_product_colors', 'fn_sync_derived_product_flags', 'fn_sync_is_new_expires_at', 'fn_sync_novelty_to_product', 'fn_sync_product_colors_from_variants', 'fn_sync_product_has_sizes', 'fn_sync_product_materials_to_jsonb', 'fn_sync_product_view_count', 'fn_sync_variant_to_product', 'fn_trigger_propagate_category_min', 'fn_propagate_category_min_quantity', 'fn_trigger_rebuild_swatches_on_variant', 'fn_update_all_seo_scores', 'trg_update_is_thermal', 'fn_recalculate_all_sale_prices', 'fn_normalize_product_dimensions', 'fn_update_product_dimensions', 'fn_sync_single_product_dimensions', 'fn_link_asia_colors_from_bronze', 'fn_link_sm_colors_from_title', 'fn_reprocessar_variantes_sem_cor']),
    ('enriquecimento', ARRAY['fn_enrich_commercial_xbz', 'fn_sm_site_promote', 'fn_asia_site_promote_to_gold', 'fn_spot_gold_enrich', 'fn_promote_packaging_to_gold', 'fn_save_ai_enrichment_results', 'fn_backfill_product_attributes_safe', 'fn_batch_populate_packing'])
  ) AS t(origem, nomes) LOOP
    FOREACH n IN ARRAY g.nomes LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = n AND prokind = 'f') THEN
        v_ausentes := v_ausentes || n;     -- função que não existe neste banco: nada a marcar
        CONTINUE;
      END IF;
      FOR r IN SELECT p.oid::regprocedure AS assinatura FROM pg_proc p
                WHERE p.pronamespace = 'public'::regnamespace AND p.proname = n AND p.prokind = 'f' LOOP
        EXECUTE format('ALTER FUNCTION %s SET app.write_source = %L', r.assinatura, g.origem);
        v_total := v_total + 1;
      END LOOP;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'write_source: % funções marcadas; ausentes neste banco: %', v_total, v_ausentes;
END
$marca$;

-- ── (4) fn_spr_before_write: pendência de cadastro não some quando chega estoque ──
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
    -- GUARD (fix_version=2026-12-09_spr_reland_keeps_pending): só devolve para 'processed'
    -- quando o gravador ACABOU de pôr 'pending' (OLD.status era outro) com o mesmo hash. Se a
    -- linha já estava 'pending' (mudança de cadastro ainda não promovida) e chega só estoque
    -- (hash igual, status 'pending' repetido), a pendência fica. ANTI-REGRESSÃO: NÃO REMOVER.
    IF NEW.product_id IS NOT NULL
       AND NEW.status = 'pending'::supplier_raw_status
       AND OLD.status IS DISTINCT FROM 'pending'::supplier_raw_status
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


-- ── (3) recalcula locked_fields dos produtos ativos ─────────────────────────
-- soft-delete-exempt: cópia de segurança do locked_fields antigo, só para o rollback (append-only, sem uso do app)
CREATE TABLE IF NOT EXISTS public._bkp_locked_fields_20261209 (
  product_id          uuid PRIMARY KEY,
  locked_fields_antigo text[] NOT NULL,
  locked_fields_novo   text[] NOT NULL,
  liberados            text[] NOT NULL,
  mantidos_duvidosos   text[] NOT NULL,
  saved_at             timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_locked_fields_20261209 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_locked_fields_20261209 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_locked_fields_20261209 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_locked_fields_20261209 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_locked_fields_20261209 TO service_role;
  END IF;
END $$;
COMMENT ON TABLE public._bkp_locked_fields_20261209 IS
  'locked_fields dos produtos ativos antes da 20261209160000 (rollback). liberados = travas que saíram; mantidos_duvidosos = travas que ficaram sem prova de edição humana. Sem acesso pelo app.';

CREATE TEMP TABLE _trava_cls ON COMMIT DROP AS
WITH l AS (
  SELECT p.id, f AS campo, to_jsonb(p) AS pj, p.padronizacao_id
    FROM public.products p, unnest(p.locked_fields) f
   WHERE p.is_active AND NOT p.is_deleted
)
SELECT l.id, l.campo,
  CASE
   WHEN l.campo = 'stock_quantity' THEN
     (pj->>'stock_quantity')::int IS NOT DISTINCT FROM
       (SELECT COALESCE(SUM(v.quantity), 0)::int
          FROM public.product_variants pv
          LEFT JOIN public.variant_supplier_sources v ON v.variant_id = pv.id AND v.is_active
         WHERE pv.product_id = l.id AND pv.is_active)
   WHEN l.campo = 'colors' THEN
     (pj->'colors') IS NOT DISTINCT FROM
       (SELECT COALESCE(jsonb_agg(DISTINCT color_name ORDER BY color_name), '[]'::jsonb)
          FROM public.product_variants
         WHERE product_id = l.id AND is_active AND color_name IS NOT NULL AND color_name <> '')
   WHEN l.campo = 'primary_image_url' THEN
     (pj->>'primary_image_url') IN (SELECT url_cdn FROM public.product_images WHERE product_id = l.id AND is_active)
   WHEN l.campo = 'images' THEN
     COALESCE((SELECT bool_and(e IN (SELECT to_jsonb(url_cdn) FROM public.product_images WHERE product_id = l.id AND is_active))
                 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(pj->'images') = 'array' THEN pj->'images' ELSE '[]'::jsonb END) e), true)
     AND jsonb_array_length(CASE WHEN jsonb_typeof(pj->'images') = 'array' THEN pj->'images' ELSE '[]'::jsonb END) =
         (SELECT count(*) FROM public.product_images
           WHERE product_id = l.id AND is_active AND image_type NOT IN ('box','pouch','location','area','component'))
   WHEN l.campo IN ('name','description','short_description','cost_price','weight_g','height_cm','width_cm','length_cm',
                    'dimensions_display','box_length_cm','box_width_cm','box_height_cm','box_weight_kg','box_volume_cm3',
                    'box_quantity','box_inner_quantity','capacities','capacity_ml','packing_type','ncm_code','engraving_type') THEN
     (SELECT (pj -> l.campo) IS NOT DISTINCT FROM (to_jsonb(s) -> l.campo)
        FROM public.produtos_padronizacao s WHERE s.id = l.padronizacao_id)
   ELSE NULL      -- sem fonte automática (sale_price, category_id, main_category_id, is_active...): fica travado
  END AS igual
FROM l;

CREATE TEMP TABLE _trava_novo ON COMMIT DROP AS
SELECT p.id,
       p.locked_fields AS antigo,
       COALESCE((SELECT array_agg(f ORDER BY n) FROM unnest(p.locked_fields) WITH ORDINALITY u(f, n)
                  WHERE NOT EXISTS (SELECT 1 FROM _trava_cls c WHERE c.id = p.id AND c.campo = f AND c.igual IS TRUE)), '{}'::text[]) AS novo,
       COALESCE((SELECT array_agg(f ORDER BY n) FROM unnest(p.locked_fields) WITH ORDINALITY u(f, n)
                  WHERE EXISTS (SELECT 1 FROM _trava_cls c WHERE c.id = p.id AND c.campo = f AND c.igual IS TRUE)), '{}'::text[]) AS liberados
  FROM public.products p
 WHERE p.id IN (SELECT id FROM _trava_cls);

INSERT INTO public._bkp_locked_fields_20261209 (product_id, locked_fields_antigo, locked_fields_novo, liberados, mantidos_duvidosos)
SELECT id, antigo, novo, liberados, novo FROM _trava_novo WHERE cardinality(liberados) > 0
ON CONFLICT (product_id) DO NOTHING;

SELECT set_config('app.write_source', 'migration', true);
UPDATE public.products p
   SET locked_fields = n.novo
  FROM _trava_novo n
 WHERE p.id = n.id AND cardinality(n.liberados) > 0
   AND p.locked_fields IS NOT DISTINCT FROM n.antigo;

SELECT set_config('app.write_source', '', true);   -- não deixa a marca 'migration' vazar para o resto da transação

DO $rel$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.campo, count(*) FILTER (WHERE c.igual IS TRUE) AS saem, count(*) FILTER (WHERE c.igual IS NOT TRUE) AS ficam
             FROM _trava_cls c GROUP BY 1 ORDER BY 2 DESC LOOP
    RAISE NOTICE 'locked_fields %: saem %, ficam %', r.campo, r.saem, r.ficam;
  END LOOP;
END
$rel$;
