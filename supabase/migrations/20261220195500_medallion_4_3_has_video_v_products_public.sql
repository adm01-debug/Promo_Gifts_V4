-- 20261220195500 — Medallion 4.3 item 2: has_video em v_products_public (selo de vídeo no card)
--
-- O card do catálogo não sabe se o produto tem vídeo: a consulta leve não lê
-- `videos` (array jsonb pesado) e não havia coluna derivada. 837 produtos ativos
-- têm vídeo (produção, 13/12/2026). O plano v3.3 pede has_video calculado na
-- VIEW, não como coluna nova em products.
--
-- O que faz: CREATE OR REPLACE VIEW com a definição atual de produção (md5 de
-- pg_get_viewdef com search_path vazio = ea86b30ae659185ff0b5bb88fdd8e55b, idêntica ao sandbox da cadeia)
-- + UMA coluna no fim: has_video boolean. Nada mais muda (mesmas 182 colunas,
-- mesma ordem, mesmo WHERE, mesmo security_invoker=false). CREATE OR REPLACE
-- preserva os GRANTs existentes; anon NÃO ganha grant na coluna nova (anon só
-- tem grants por coluna nesta view e não precisa do selo: o catálogo leve já é
-- só para logado). Os 39 objetos que dependem da view não são tocados.
--
-- Trava: aborta se a view não estiver no corpo esperado (antes ou depois),
-- para nunca sobrescrever uma mudança que outra migration tenha feito.
-- Idempotente: rodar de novo aceita o md5 pós-migration.
-- Rollback: supabase/rollbacks/20261220195500_rollback.sql (remover coluna de view exige
-- DROP VIEW + 39 dependentes; o rollback é documental e verifica o estado).

SELECT pg_advisory_xact_lock(hashtext('medallion_4_3_has_video'));

DO $guard$
DECLARE v_md5 text;
BEGIN
  SET LOCAL search_path = '';
  v_md5 := md5(pg_get_viewdef('public.v_products_public'::regclass));
  IF v_md5 NOT IN ('ea86b30ae659185ff0b5bb88fdd8e55b', '728ed38dbb46948ed02c99feaaf89d4e') THEN
    RAISE EXCEPTION 'MEDALLION-4.3: v_products_public fora do corpo esperado (md5 %) — abortado sem alterar nada', v_md5;
  END IF;
END
$guard$;

CREATE OR REPLACE VIEW public.v_products_public
WITH (security_invoker = false) AS
 SELECT p.id,
    p.name,
    p.description,
    p.sku,
    p.category_id,
    p.supplier_id,
    NULL::numeric AS cost_price,
    p.sale_price,
    p.stock_quantity,
    p.is_active AS active,
    p.created_at,
    p.updated_at,
    NULL::numeric AS suggested_price,
        CASE
            WHEN ((p.length_cm IS NOT NULL) OR (p.width_cm IS NOT NULL) OR (p.height_cm IS NOT NULL) OR (p.weight_g IS NOT NULL) OR (p.diameter_cm IS NOT NULL) OR (p.shape_type IS NOT NULL)) THEN jsonb_build_object('length_cm', p.length_cm, 'width_cm', p.width_cm, 'height_cm', p.height_cm, 'weight_g', p.weight_g, 'diameter_cm', p.diameter_cm, 'shape_type', p.shape_type, 'unit_detected', p.dimensions_source)
            ELSE NULL::jsonb
        END AS dimensions,
    p.images,
    p.primary_image_url,
    p.videos,
    p.allows_personalization,
    p.colors,
    p.materials,
    p.tags,
    p.meta_title,
    p.meta_description,
    p.meta_keywords,
    p.is_featured,
    p.is_new,
    p.is_on_sale,
    p.view_count,
    p.favorite_count,
    p.order_count,
    NULL::uuid AS organization_id,
    p.product_type,
    p.is_active,
    NULL::uuid AS created_by,
    NULL::uuid AS updated_by,
    p.sku_promo,
    p.short_description,
    p.main_category_id,
    p.brand,
    p.is_deleted,
    p.deleted_at,
    p.is_kit,
    p.is_bestseller,
    p.min_quantity,
    p.box_length_mm,
    p.box_width_mm,
    p.box_height_mm,
    p.box_weight_kg,
    p.has_colors,
    p.has_sizes,
    p.ean,
    p.gtin,
    p.ncm_code,
    p.origin_country,
    p.warranty_months,
    NULL::character varying(100) AS manufacturer_sku,
    p.last_stock_update_at,
    p.supplier_reference,
    p.is_textil,
    p.has_capacity,
    p.combined_sizes,
    p.gender,
    p.is_stockout,
    NULL::boolean AS is_online_exclusive,
    NULL::integer AS catalog_page,
    p.weight_g,
    p.length_cm,
    p.width_cm,
    p.height_cm,
    p.dimensions_display,
    p.box_length_cm,
    p.box_width_cm,
    p.box_height_cm,
    p.box_volume_cm3,
    p.box_quantity,
    p.box_inner_quantity,
    p.packing_type,
    p.repacking_type,
    p.capacities,
    NULL::timestamp with time zone AS last_sync_at,
    NULL::uuid AS last_sync_supplier_id,
    NULL::character varying AS sync_status,
    p.diameter_cm,
    p.shape_type,
    p.internal_height_cm,
    p.internal_width_cm,
    p.internal_length_cm,
    p.internal_diameter_cm,
    p.packaging_material,
    p.packaging_color,
    NULL::boolean AS has_inner_cradle,
    NULL::character varying(50) AS cradle_material,
    p.packaging_finish,
    p.is_imported,
    p.lead_time_days,
    NULL::boolean AS requires_minimum_order,
    p.supply_mode,
    p.is_thermal,
    p.capacity_ml,
    p.slug,
    p.ai_summary,
    p.key_benefits,
    p.use_cases,
    p.target_audience,
    p.schema_json,
    p.canonical_url,
    p.robots_meta,
    p.seo_score,
    p.seo_last_audit_at,
    p.seo_issues,
    p.og_title,
    p.og_description,
    p.og_image_url,
    p.description_packaging_info,
    p.has_optional_packaging,
    p.optional_packaging_ref,
    p.packing_classification,
    (p.ipi_rate)::numeric AS ipi_rate,
    (p.tax_reference_state)::character varying AS tax_reference_state,
    p.engraving_type,
    p.supplier_updated_at,
    p.has_gift_box,
    p.min_order_quantity,
    p.ai_title,
    p.ai_description,
    p.ai_version,
    p.ai_generated_at,
    p.ai_model,
    p.box_image,
    p.repacking_classification,
    p.has_commercial_packaging,
    p.packaging_context,
    p.bitrix_product_id,
    p.novelty_detected_at,
    p.novelty_expires_at,
    p.ncm_id,
    NULL::timestamp with time zone AS bitrix_images_synced_at,
    p.is_featured_expires_at,
    p.is_bestseller_expires_at,
    p.is_on_sale_expires_at,
    p.is_new_expires_at,
    p.supplier_product_url,
    p.freight_class,
    p.cubic_weight,
    NULL::text AS auto_category,
    p.auto_material,
    NULL::double precision AS classification_confidence,
    p.price_updated_at,
    NULL::text AS external_id,
    p.price_freshness_threshold_days,
    p.set_image_url,
    p.is_seasonal,
    p.pvc_free,
    p.supplier_type,
    p.supplier_subtype,
    p.supplier_type_code,
    p.supplier_subtype_code,
    p.price_verified_at,
    p.circumference_cm,
    p.search_vector,
    p.primary_image_fallback_url,
    COALESCE(lc.leaf_category_id, p.main_category_id, p.category_id) AS leaf_category_id,
    lc.leaf_category_name,
    lc.leaf_category_level,
    lc.leaf_category_slug,
    COALESCE(lc.leaf_category_id_safe, p.main_category_id, p.category_id) AS leaf_category_id_safe,
    p.color_swatches,
    p.dimensions_source,
    p.default_carrier,
    p.shipping_weight_kg,
    p.shipping_width_cm,
    p.shipping_height_cm,
    p.shipping_length_cm,
    p.requires_special_shipping,
    p.shipping_notes,
    p.icms_rate,
    p.pis_rate,
    p.cofins_rate,
    p.cfop,
    p.csosn,
    p.cest,
    p.tax_regime,
    ((jsonb_typeof(p.videos) = 'array'::text) AND (jsonb_array_length(p.videos) > 0)) AS has_video
   FROM (public.products p
     LEFT JOIN internal.mv_product_leaf_category lc ON ((lc.product_id = p.id)))
  WHERE ((p.is_deleted IS NOT TRUE) AND (p.is_active = true));

COMMENT ON COLUMN public.v_products_public.has_video IS
  'Medallion 4.3: true quando products.videos é array não vazio. Usado pelo selo de vídeo do card do catálogo (consulta leve, só logado).';

DO $post$
DECLARE v_md5 text; v_n int; v_anon boolean;
BEGIN
  SET LOCAL search_path = '';
  v_md5 := md5(pg_get_viewdef('public.v_products_public'::regclass));
  IF v_md5 <> '728ed38dbb46948ed02c99feaaf89d4e' THEN
    RAISE EXCEPTION 'MEDALLION-4.3: v_products_public depois da migration não é o esperado (md5 %)', v_md5;
  END IF;
  SELECT count(*) INTO v_n FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'v_products_public';
  IF v_n <> 183 THEN
    RAISE EXCEPTION 'MEDALLION-4.3: esperava 183 colunas em v_products_public, achei %', v_n;
  END IF;
  SELECT has_column_privilege('anon', 'public.v_products_public', 'has_video', 'SELECT') INTO v_anon;
  IF v_anon THEN
    RAISE EXCEPTION 'MEDALLION-4.3: anon não deveria ler has_video';
  END IF;
END
$post$;
