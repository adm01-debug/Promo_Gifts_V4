-- Fixture do teste anon-codigo-fornecedor (Postgres descartavel, sem rede).
-- Espelha SOMENTE o necessario de producao (snapshot supabase/baseline/20261208120000_baseline_schema.sql):
--   * public.v_products_public: as 182 colunas do contrato .security/public-views-columns.json
--     (tabela-base sintetica com os mesmos nomes; colunas mascaradas = NULL, security_invoker=false);
--   * public.v_site_products_public: definicao literal do baseline (security_invoker=true);
--   * 4 funcoes com o corpo LITERAL do baseline: fn_assert_public_contract, fn_run_smoke_tests,
--     fn_verify_anon_catalog_grants, get_catalog_bestseller_page;
--   * ACLs do baseline (anon SELECT na view, EXECUTE no RPC) e stubs minimos para os corpos compilarem.
-- Dados sinteticos. Gerado a partir do baseline; nao e dump.
SET client_min_messages = warning;
DO $r$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $r$;
CREATE SCHEMA IF NOT EXISTS analytics;
CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA public, analytics, extensions TO anon, authenticated, service_role;

-- stubs lidos pelos corpos das funcoes
CREATE TABLE analytics.mv_product_cards (product_id uuid);
CREATE TABLE public.v_products_min_price (product_id uuid);
CREATE TABLE public.product_variants (id uuid, product_id uuid);
CREATE TABLE public.product_images (id uuid, product_id uuid);
CREATE TABLE public.mv_product_intelligence (product_id uuid, turnover_score numeric);
CREATE TABLE public.quote_items (product_id uuid, quantity integer);
CREATE TABLE extensions.pg_stat_statements (query text);

CREATE TABLE public.products (
  id uuid,
  name text,
  description text,
  sku text,
  category_id uuid,
  supplier_id uuid,
  cost_price numeric,
  sale_price numeric,
  stock_quantity integer,
  active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  suggested_price numeric,
  dimensions text,
  images jsonb,
  primary_image_url text,
  videos text,
  allows_personalization boolean,
  colors text,
  materials text,
  tags text,
  meta_title text,
  meta_description text,
  meta_keywords text,
  is_featured boolean,
  is_new boolean,
  is_on_sale text,
  view_count text,
  favorite_count text,
  order_count text,
  organization_id uuid,
  product_type text,
  is_active boolean,
  created_by uuid,
  updated_by uuid,
  sku_promo text,
  short_description text,
  main_category_id uuid,
  brand text,
  is_deleted boolean,
  deleted_at text,
  is_kit boolean,
  is_bestseller boolean,
  min_quantity integer,
  box_length_mm text,
  box_width_mm text,
  box_height_mm text,
  box_weight_kg text,
  has_colors text,
  has_sizes text,
  ean text,
  gtin text,
  ncm_code text,
  origin_country text,
  warranty_months text,
  manufacturer_sku text,
  last_stock_update_at text,
  supplier_reference text,
  is_textil text,
  has_capacity text,
  combined_sizes text,
  gender text,
  is_stockout text,
  is_online_exclusive text,
  catalog_page text,
  weight_g text,
  length_cm text,
  width_cm text,
  height_cm text,
  dimensions_display text,
  box_length_cm text,
  box_width_cm text,
  box_height_cm text,
  box_volume_cm3 text,
  box_quantity text,
  box_inner_quantity text,
  packing_type text,
  repacking_type text,
  capacities text,
  last_sync_at text,
  last_sync_supplier_id text,
  sync_status text,
  diameter_cm text,
  shape_type text,
  internal_height_cm text,
  internal_width_cm text,
  internal_length_cm text,
  internal_diameter_cm text,
  packaging_material text,
  packaging_color text,
  has_inner_cradle text,
  cradle_material text,
  packaging_finish text,
  is_imported text,
  lead_time_days text,
  requires_minimum_order text,
  supply_mode text,
  is_thermal text,
  capacity_ml text,
  slug text,
  ai_summary text,
  key_benefits text,
  use_cases text,
  target_audience text,
  schema_json text,
  canonical_url text,
  robots_meta text,
  seo_score text,
  seo_last_audit_at text,
  seo_issues text,
  og_title text,
  og_description text,
  og_image_url text,
  description_packaging_info text,
  has_optional_packaging text,
  optional_packaging_ref text,
  packing_classification text,
  ipi_rate text,
  tax_reference_state text,
  engraving_type text,
  supplier_updated_at text,
  has_gift_box boolean,
  min_order_quantity text,
  ai_title text,
  ai_description text,
  ai_version text,
  ai_generated_at text,
  ai_model text,
  box_image text,
  repacking_classification text,
  has_commercial_packaging boolean,
  packaging_context text,
  bitrix_product_id text,
  novelty_detected_at text,
  novelty_expires_at text,
  ncm_id text,
  bitrix_images_synced_at text,
  is_featured_expires_at text,
  is_bestseller_expires_at text,
  is_on_sale_expires_at text,
  is_new_expires_at text,
  supplier_product_url text,
  freight_class text,
  cubic_weight text,
  auto_category text,
  auto_material text,
  classification_confidence text,
  price_updated_at text,
  external_id text,
  price_freshness_threshold_days text,
  set_image_url text,
  is_seasonal text,
  pvc_free text,
  supplier_type text,
  supplier_subtype text,
  supplier_type_code text,
  supplier_subtype_code text,
  price_verified_at text,
  circumference_cm text,
  search_vector text,
  primary_image_fallback_url text,
  leaf_category_id text,
  leaf_category_name text,
  leaf_category_level text,
  leaf_category_slug text,
  leaf_category_id_safe text,
  color_swatches jsonb,
  dimensions_source text,
  default_carrier text,
  shipping_weight_kg text,
  shipping_width_cm text,
  shipping_height_cm text,
  shipping_length_cm text,
  requires_special_shipping text,
  shipping_notes text,
  icms_rate text,
  pis_rate text,
  cofins_rate text,
  cfop text,
  csosn text,
  cest text,
  tax_regime text
);
CREATE VIEW public.v_products_public WITH (security_invoker='false') AS
SELECT
  p.id,
  p.name,
  p.description,
  p.sku,
  p.category_id,
  p.supplier_id,
  NULL::numeric AS cost_price,
  p.sale_price,
  p.stock_quantity,
  p.active,
  p.created_at,
  p.updated_at,
  NULL::numeric AS suggested_price,
  p.dimensions,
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
  NULL::text AS manufacturer_sku,
  p.last_stock_update_at,
  p.supplier_reference,
  p.is_textil,
  p.has_capacity,
  p.combined_sizes,
  p.gender,
  p.is_stockout,
  NULL::text AS is_online_exclusive,
  NULL::text AS catalog_page,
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
  NULL::text AS last_sync_at,
  NULL::text AS last_sync_supplier_id,
  NULL::text AS sync_status,
  p.diameter_cm,
  p.shape_type,
  p.internal_height_cm,
  p.internal_width_cm,
  p.internal_length_cm,
  p.internal_diameter_cm,
  p.packaging_material,
  p.packaging_color,
  NULL::text AS has_inner_cradle,
  NULL::text AS cradle_material,
  p.packaging_finish,
  p.is_imported,
  p.lead_time_days,
  NULL::text AS requires_minimum_order,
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
  p.ipi_rate,
  p.tax_reference_state,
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
  NULL::text AS bitrix_images_synced_at,
  p.is_featured_expires_at,
  p.is_bestseller_expires_at,
  p.is_on_sale_expires_at,
  p.is_new_expires_at,
  p.supplier_product_url,
  p.freight_class,
  p.cubic_weight,
  NULL::text AS auto_category,
  p.auto_material,
  NULL::text AS classification_confidence,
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
  p.leaf_category_id,
  p.leaf_category_name,
  p.leaf_category_level,
  p.leaf_category_slug,
  p.leaf_category_id_safe,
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
  p.tax_regime
FROM public.products p
WHERE p.is_deleted IS NOT TRUE AND p.is_active = true;
ALTER VIEW public.v_products_public OWNER TO postgres;
CREATE OR REPLACE VIEW public.v_site_products_public WITH ("security_invoker"='true', "security_barrier"='true') AS
 SELECT "id",
    "name",
    "sku",
    "slug",
    "primary_image_url",
    "primary_image_fallback_url",
    "set_image_url",
    "og_image_url",
    "images",
    "category_id",
    "main_category_id",
    "short_description",
    "description",
    "ai_title",
    "ai_summary",
    "ai_description",
    "brand",
    "min_quantity",
    "is_new",
    "is_featured",
    "is_bestseller",
    "is_kit",
    "allows_personalization",
    "has_commercial_packaging",
    "has_gift_box",
    "colors",
    "materials",
    "dimensions",
    "width_cm",
    "height_cm",
    "length_cm",
    "capacity_ml",
    "weight_g",
    "created_at",
    "is_active",
        CASE
            WHEN ("jsonb_typeof"(COALESCE("color_swatches", '[]'::"jsonb")) = 'array'::"text") THEN ( SELECT COALESCE("jsonb_agg"("jsonb_strip_nulls"("jsonb_build_object"('color_name', ("swatch"."value" ->> 'color_name'::"text"), 'color_hex', ("swatch"."value" ->> 'color_hex'::"text"), 'image_url', ("swatch"."value" ->> 'image_url'::"text")))), '[]'::"jsonb") AS "coalesce"
               FROM "jsonb_array_elements"("p"."color_swatches") "swatch"("value"))
            ELSE '[]'::"jsonb"
        END AS "color_swatches"
   FROM "public"."v_products_public" "p"
  WHERE ("is_active" IS TRUE);


-- ACLs do baseline (linhas 122105-122124, 122131 e 127469-127471)
GRANT SELECT(id), SELECT(is_active), SELECT(is_deleted) ON TABLE public.products TO anon;
GRANT SELECT ON TABLE public.v_products_public TO anon, authenticated;
GRANT ALL ON TABLE public.v_products_public TO service_role;
GRANT SELECT ON TABLE public.v_site_products_public TO anon, authenticated;
GRANT ALL ON TABLE public.v_site_products_public TO service_role;
GRANT SELECT ON public.mv_product_intelligence, public.quote_items TO authenticated, service_role;

-- Funcoes (corpo literal do baseline). check_function_bodies=off so aqui: o corpo dos
-- guardas referencia dezenas de objetos que a fixture nao replica.
SET check_function_bodies = off;

CREATE OR REPLACE FUNCTION "public"."fn_assert_public_contract"() RETURNS TABLE("check_name" "text", "status" "text", "detail" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'analytics'
    AS $$
  WITH base AS (
    SELECT
      (SELECT count(*) FROM products WHERE is_active AND is_deleted IS NOT TRUE)                                   AS prod_visible,
      (SELECT count(*) FROM v_products_public)                                                                     AS vpp,
      (SELECT count(*) FROM mv_product_cards)                                                                      AS cards,
      (SELECT count(*) FROM v_products_public WHERE cost_price IS NOT NULL)                                        AS cost_leak,
      (SELECT count(*) FROM v_products_public WHERE suggested_price IS NOT NULL)                                   AS sugg_leak,
      (SELECT count(*) FROM products p WHERE p.is_active AND p.is_deleted IS NOT TRUE
         AND NOT EXISTS (SELECT 1 FROM v_products_min_price m WHERE m.product_id=p.id))                            AS no_minprice,
      (SELECT count(*) FROM product_variants pv WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id=pv.product_id)) AS orphan_var,
      (SELECT count(*) FROM product_images pi WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id=pi.product_id))   AS orphan_img,
      (SELECT count(*) FROM pg_matviews WHERE schemaname='analytics' AND NOT ispopulated)                          AS mv_unpop,
      has_column_privilege('anon','public.products','cost_price','SELECT')                                         AS anon_cost,
      has_table_privilege('anon','public.v_products_public','SELECT')                                              AS anon_vpp
  )
  SELECT 'P0_cost_price_nao_vaza',        CASE WHEN cost_leak=0 THEN 'PASS' ELSE 'FAIL' END, 'linhas_com_custo='||cost_leak FROM base
  UNION ALL SELECT 'P0_suggested_nao_vaza', CASE WHEN sugg_leak=0 THEN 'PASS' ELSE 'FAIL' END, 'linhas='||sugg_leak FROM base
  UNION ALL SELECT 'paridade_vpp_vs_ativos', CASE WHEN vpp=prod_visible THEN 'PASS' ELSE 'FAIL' END, vpp||' vs '||prod_visible FROM base
  UNION ALL SELECT 'paridade_cards_vs_vpp',  CASE WHEN cards=vpp THEN 'PASS' ELSE 'WARN' END, cards||' vs '||vpp||' (cards=matview refresh horario, ate ~1h)' FROM base
  UNION ALL SELECT 'todo_visivel_tem_preco',  CASE WHEN no_minprice=0 THEN 'PASS' ELSE 'WARN' END, 'sem_preco='||no_minprice FROM base
  UNION ALL SELECT 'zero_variantes_orfas',    CASE WHEN orphan_var=0 THEN 'PASS' ELSE 'FAIL' END, 'orfas='||orphan_var FROM base
  UNION ALL SELECT 'zero_imagens_orfas',      CASE WHEN orphan_img=0 THEN 'PASS' ELSE 'FAIL' END, 'orfas='||orphan_img FROM base
  UNION ALL SELECT 'matviews_populadas',      CASE WHEN mv_unpop=0 THEN 'PASS' ELSE 'FAIL' END, 'nao_populadas='||mv_unpop FROM base
  UNION ALL SELECT 'anon_SEM_grant_custo',    CASE WHEN anon_cost=false THEN 'PASS' ELSE 'FAIL' END, 'anon_grant_cost='||anon_cost FROM base
  UNION ALL SELECT 'anon_LE_view_publica',    CASE WHEN anon_vpp THEN 'PASS' ELSE 'FAIL' END, 'anon_grant_vpp='||anon_vpp FROM base;
$$;

CREATE OR REPLACE FUNCTION "public"."fn_run_smoke_tests"() RETURNS TABLE("test_name" "text", "result" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN QUERY SELECT 'auth_schema_accessible'::text,
    CASE WHEN to_regclass('auth.users') IS NOT NULL
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'critical_tables_exist'::text,
    CASE WHEN EXISTS (SELECT 1 FROM products LIMIT 1)
          AND EXISTS (SELECT 1 FROM product_variants LIMIT 1)
          AND EXISTS (SELECT 1 FROM variant_supplier_sources LIMIT 1)
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'critical_indexes_exist'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_indexes WHERE indexname='idx_products_supplier')
          AND EXISTS (SELECT 1 FROM pg_indexes WHERE indexname='idx_variant_supplier_sources_supplier_id')
         THEN '✅ PASS' ELSE '❌ FAIL: critical supplier indexes missing' END;
  RETURN QUERY SELECT 'essential_extensions'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron')
          AND EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_net')
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'rls_coverage'::text,
    CASE WHEN (SELECT COUNT(*) FROM (
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
    ) t) = 0 THEN '✅ PASS'
    ELSE '❌ FAIL: ' || (SELECT COUNT(*) FROM (
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
    ) t)::text || ' tables without RLS' END;
  RETURN QUERY SELECT 'rls_profiles_no_recursion'::text,
    CASE WHEN (SELECT COUNT(*) FROM pg_policies WHERE tablename='profiles') >= 3
         THEN '✅ PASS' ELSE '⚠️ WARN: profiles has < 3 policies' END;
  RETURN QUERY SELECT 'realtime_configured'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'health_functions_exist'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                      WHERE n.nspname='public' AND p.proname='fn_run_smoke_tests')
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'no_orphan_variants'::text,
    CASE WHEN (SELECT COUNT(*) FROM product_variants pv
               WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id=pv.product_id)) = 0
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'products_have_name_and_sku'::text,
    CASE WHEN (SELECT COUNT(*) FROM products WHERE (name IS NULL OR name='') AND is_deleted=false) = 0
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'fiscal_ncm_coverage'::text,
    CASE WHEN (SELECT COUNT(*) FROM products WHERE ncm_code IS NOT NULL AND is_deleted=false) > 0
         THEN '✅ PASS' ELSE '⚠️ WARN: no ncm_code set' END;
  RETURN QUERY SELECT 'stock_cache_positive'::text,
    CASE WHEN (SELECT COUNT(*) FROM products WHERE stock_quantity > 0 AND is_deleted=false) > 1000
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'cron_health_1h'::text,
    CASE WHEN (SELECT COUNT(*) FROM cron.job_run_details
               WHERE start_time > now()-interval '1 hour' AND status='succeeded') > 0
         THEN '✅ PASS' ELSE '❌ FAIL: no cron in 1h' END;
  RETURN QUERY SELECT 'variants_have_preferred_supplier'::text,
    CASE WHEN (SELECT COUNT(*) FROM product_variants pv
               WHERE NOT EXISTS (SELECT 1 FROM variant_supplier_sources vss
                                 WHERE vss.variant_id=pv.id AND vss.is_preferred=true)
                 AND pv.is_active=true) < 100
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'trends_functions_exist'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                      WHERE n.nspname='public' AND p.proname='get_trending_products')
         THEN '✅ PASS' ELSE '❌ FAIL: get_trending_products missing' END;
  RETURN QUERY SELECT 'trends_anon_tracking_enabled'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_policies
                      WHERE tablename='product_views'
                        AND policyname='anon_can_insert_product_views')
         THEN '✅ PASS' ELSE '❌ FAIL: anon_can_insert_product_views missing' END;
  RETURN QUERY SELECT 'trends_cache_single_unique_index'::text,
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables
                      WHERE table_schema='public' AND table_name='saved_trends_views')
         THEN '✅ PASS' ELSE '❌ FAIL: saved_trends_views missing' END;
  RETURN QUERY SELECT 'trends_debounce_race_fix'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_indexes
                      WHERE tablename='product_views' AND indexname='idx_product_views_product_id')
         THEN '✅ PASS' ELSE '❌ FAIL: idx_product_views_product_id missing' END;
  RETURN QUERY SELECT 'trends_funnel_valid'::text,
    CASE WHEN (SELECT COUNT(*) FROM product_views WHERE created_at > now()-interval '90 days') > 0
         THEN '✅ PASS (' || (SELECT COUNT(*) FROM product_views
               WHERE created_at > now()-interval '90 days')::text || ' views 90d)'
         ELSE '⚠️ WARN: no product_views in 90d' END;
  RETURN QUERY SELECT 'trends_insights_payload_valid'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                      WHERE n.nspname='public' AND p.proname='fn_generate_trends_insights')
         THEN '✅ PASS' ELSE '❌ FAIL: fn_generate_trends_insights missing' END;
  RETURN QUERY SELECT 'trends_no_suspicious_results_count'::text,
    CASE WHEN (SELECT COUNT(*) FROM product_views) < 10000000
         THEN '✅ PASS (' || (SELECT COUNT(*) FROM product_views)::text || ' total views)'
         ELSE '⚠️ WARN: product_views count very high' END;
  RETURN QUERY SELECT 'trends_performance_indexes'::text,
    CASE WHEN (SELECT COUNT(*) FROM pg_indexes WHERE tablename='product_views') >= 3
         THEN '✅ PASS' ELSE '❌ FAIL: insufficient indexes on product_views' END;
  RETURN QUERY SELECT 'trends_top_products_numeric_sort'::text, '✅ PASS'::text;
  RETURN QUERY SELECT 'srt_pipeline_objects_exist'::text,
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables
                      WHERE table_schema='public' AND table_name='supplier_replenishment_events')
          AND EXISTS (SELECT 1 FROM pg_matviews
                      WHERE schemaname='public' AND matviewname='mv_supplier_reliability')
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'srt_resolution_values_valid'::text,
    CASE WHEN (SELECT COUNT(*) FROM supplier_replenishment_events
               WHERE resolution NOT IN ('pending','fulfilled','expired','superseded')) = 0
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'srt_fulfilled_has_actuals'::text,
    CASE WHEN (SELECT COUNT(*) FROM supplier_replenishment_events
               WHERE resolution='fulfilled'
                 AND (actual_date IS NULL OR actual_quantity IS NULL)) = 0
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'srt_mv_recently_refreshed'::text,
    CASE WHEN (SELECT EXTRACT(EPOCH FROM (now()-MAX(refreshed_at)))/60
               FROM mv_supplier_reliability) < 20
         THEN '✅ PASS' ELSE '❌ FAIL: MV stale > 20min' END;
  RETURN QUERY SELECT 'srt_arrival_snapshot_index'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_indexes WHERE indexname='idx_sre_arrival_snapshot')
         THEN '✅ PASS' ELSE '❌ FAIL' END;
  RETURN QUERY SELECT 'ai_queue_cleanup_cron_exists'::text,
    CASE WHEN EXISTS (SELECT 1 FROM cron.job
                      WHERE jobname='ai-queue-stuck-cleanup' AND active=true)
         THEN '✅ PASS' ELSE '❌ FAIL: cron not active' END;
  RETURN QUERY SELECT 'asia_bronze_linkage_healthy'::text,
    CASE WHEN (SELECT COUNT(*) FROM supplier_products_raw
               WHERE supplier_id='d2734e23-d633-4819-bb15-e51aa44e2118'
                 AND variant_id IS NULL) <= 10
         THEN '✅ PASS (' ||
              (SELECT COUNT(*) FROM supplier_products_raw
               WHERE supplier_id='d2734e23-d633-4819-bb15-e51aa44e2118'
                 AND variant_id IS NULL)::text || ' pending catalog)'
         ELSE '❌ FAIL: >10 unlinked ASIA Bronze rows' END;
  RETURN QUERY SELECT 'anon_badge_tables_blocked'::text,
    CASE WHEN NOT has_table_privilege('anon','public.discount_approval_requests','SELECT')
          AND NOT has_table_privilege('anon','public.workspace_notifications','SELECT')
         THEN '✅ PASS'
         ELSE '❌ FAIL: anon can read internal badge tables (hardening regression)' END;
  RETURN QUERY SELECT 'anon_grant_v_products_public'::text,
    CASE WHEN has_table_privilege('anon','public.v_products_public','SELECT')
         THEN '✅ PASS'
         ELSE '❌ FAIL: anon missing SELECT on v_products_public' END;
  RETURN QUERY SELECT 'anon_secdef_fns_blocked'::text,
    CASE WHEN NOT has_function_privilege('anon','public.user_is_org_member(uuid)','execute')
          AND NOT has_function_privilege('anon','public.is_coord_or_above(uuid)','execute')
          AND NOT has_function_privilege('anon','public.is_org_owner_or_admin(uuid)','execute')
          AND NOT has_function_privilege('anon','public.is_admin_or_above(uuid)','execute')
         THEN '✅ PASS'
         ELSE '❌ FAIL: anon can EXECUTE RLS security definer fns (hardening regression)' END;
  RETURN QUERY SELECT 'anon_count_v_products_public'::text,
    CASE WHEN (SELECT COUNT(*) FROM public.v_products_public WHERE is_active=true) > 5000
         THEN '✅ PASS (' ||
              (SELECT COUNT(*) FROM public.v_products_public WHERE is_active=true)::text ||
              ' active products)'
         ELSE '❌ FAIL: count too low (< 5000)' END;
  RETURN QUERY SELECT 'rls_tables_with_grants_have_policies'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_policies WHERE tablename='spot_health_log' AND schemaname='public')
          AND EXISTS (SELECT 1 FROM pg_policies WHERE tablename='spot_typecode_map' AND schemaname='public')
          AND EXISTS (SELECT 1 FROM pg_policies WHERE tablename='xbz_upload_mapping' AND schemaname='public')
          AND EXISTS (SELECT 1 FROM pg_policies WHERE tablename='produtos_site_padronizacao' AND schemaname='public')
         THEN '✅ PASS'
         ELSE '❌ FAIL: tables with grants but no RLS policies' END;
  RETURN QUERY SELECT 'sensitive_views_anon_blocked'::text,
    CASE WHEN NOT has_table_privilege('anon','public.bi_quotes_summary','SELECT')
          AND NOT has_table_privilege('anon','public.ai_insights_cache','SELECT')
         THEN '✅ PASS'
         ELSE '❌ FAIL: anon can read sensitive internal views (data leak risk)' END;
  RETURN QUERY SELECT 'pgrst_auto_reload_cron_active'::text,
    CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname='pgrst-schema-reload' AND active=true)
         THEN '✅ PASS'
         ELSE '❌ FAIL: pgrst-schema-reload cron missing (schema cache goes stale)' END;
  RETURN QUERY SELECT 'fn_pgrst_reload_exists'::text,
    CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                      WHERE n.nspname='public' AND p.proname='fn_pgrst_reload')
          AND NOT has_function_privilege('authenticated','public.fn_pgrst_reload()','execute')
         THEN '✅ PASS'
         ELSE '❌ FAIL: fn_pgrst_reload missing or authenticated can execute it' END;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."fn_verify_anon_catalog_grants"() RETURNS TABLE("object_name" "text", "object_kind" "text", "issue" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- (1) Views/tabelas que DEVEM ser legiveis por anon.
  --     v5: grant de COLUNA tambem conta (has_table_privilege ignora attacl).
  RETURN QUERY
  WITH req(sch, nm) AS (VALUES
    -- Views DEFINER (catalogo principal)
    ('public','v_products_public'),('public','v_suppliers_public'),
    ('public','v_variant_sale_prices_public'),
    ('public','v_tabela_preco_gravacao_oficial_public'),
    -- 9 views _public
    ('public','v_color_nuances_public'),('public','v_kit_component_media_public'),
    ('public','v_kit_component_print_areas_public'),
    ('public','v_personalization_techniques_public'),
    ('public','v_print_area_techniques_public'),('public','v_product_compositions_public'),
    ('public','v_product_properties_public'),('public','v_product_tags_public'),
    ('public','v_tags_public'),
    -- Matview publica (as internas sairam na v5: ver bloco 8)
    ('public','mv_product_compositions'),
    -- Tabelas de catalogo (nao sensiveis)
    ('public','categories'),
    ('public','color_groups'),('public','color_synonym_map'),('public','color_variations'),
    ('public','kit_typical_dims'),
    ('public','material_types'),
    ('public','print_area_techniques'),
    ('public','product_attributes'),('public','product_badge_definitions'),
    ('public','product_commemorative_dates'),
    ('public','product_kit_components'),('public','product_materials'),
    ('public','product_novelties'),('public','product_physical'),
    ('public','product_variants'),
    ('public','produto_ramo_atividade'),('public','ramo_atividade'),
    ('public','ramo_atividade_filho'),('public','spot_typecode_map'),
    ('public','supplier_sub_brands'),
    ('public','tabela_preco_gravacao_oficial_faixa'),  -- faixa de preco de venda OK
    ('public','tecnicas_gravacao'),
    ('public','color_nuances'),('public','kit_component_print_areas'),
    ('public','personalization_techniques'),('public','product_properties'),
    ('public','tags'),('public','product_tags')
  )
  SELECT req.sch||'.'||req.nm, 'table/view'::text, 'FALTA anon SELECT'::text
  FROM req
  WHERE to_regclass(req.sch||'.'||req.nm) IS NULL
     OR NOT (
       has_table_privilege('anon', (req.sch||'.'||req.nm)::regclass, 'SELECT')
       OR EXISTS (
         SELECT 1 FROM pg_attribute a
         WHERE a.attrelid = (req.sch||'.'||req.nm)::regclass
           AND a.attnum > 0 AND NOT a.attisdropped
           AND has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')
       )
     );

  -- (2) Funcoes com anon EXECUTE obrigatorio
  --     v5: fn_global_search saiu (revogada de proposito em 20261119094500).
  RETURN QUERY
  SELECT 'public.'||v.fn, 'function'::text, 'FALTA anon EXECUTE'::text
  FROM (VALUES ('fn_super_filtro'),('fn_super_filtro_facets'),('fn_super_filtro_price_range'),
               ('get_catalog_bestseller_page'),
               ('fn_product_active_for_rls')) v(fn)  -- NOVO v3: exigido pelas policies de catalogo
  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname=v.fn AND pronamespace='public'::regnamespace)
    AND NOT has_function_privilege('anon',
          (SELECT oid FROM pg_proc WHERE proname=v.fn AND pronamespace='public'::regnamespace LIMIT 1),'EXECUTE');

  -- (3) Tabelas SENSIVEIS que NAO podem ter anon SELECT
  RETURN QUERY
  SELECT 'public.'||v.nm, 'table'::text, 'VAZAMENTO: anon SELECT em tabela sensivel'::text
  FROM (VALUES ('variant_supplier_sources'),('markup_configurations'),('user_organizations'),
               ('quotes'),('quote_items'),
               ('products'),('suppliers'),   -- custo/credenciais
               ('tabela_preco_gravacao_oficial'),  -- NOVO v3: custo_setup/markup
               -- v4 (migration 20261125120000, QA etapa 008): grant herdado do legado
               -- revogado em 2026-11-25. Baseline medido em .security/anon-tables-baseline.json
               -- (2026-11-24) marcava as 13 como 'interno-grant-herdado'. Reaparecer aqui = regressao.
               ('collection_products'),('collections'),('content_articles'),
               ('favorite_item_reactions'),('favorite_items'),('favorite_lists'),
               ('product_ai_content'),('product_fiscal'),('product_seo'),
               ('product_supply'),('system_kill_switches'),('system_settings'),
               ('video_sim_results'))
             v(nm)
  WHERE to_regclass('public.'||v.nm) IS NOT NULL
    AND has_table_privilege('anon', ('public.'||v.nm)::regclass, 'SELECT');

  -- (4) pg_stat_statements NAO pode ter anon SELECT (information disclosure de queries)
  RETURN QUERY
  SELECT 'extensions.pg_stat_statements', 'system_view'::text,
         'VAZAMENTO: anon le queries SQL internas'::text
  WHERE has_table_privilege('anon', 'extensions.pg_stat_statements'::regclass, 'SELECT');

  -- (5) Funcoes sensiveis que NAO devem ter anon EXECUTE
  RETURN QUERY
  SELECT 'public.get_promo_sales_ranking', 'function'::text,
         'VAZAMENTO: anon executa ranking de vendas'::text
  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname='get_promo_sales_ranking' AND pronamespace='public'::regnamespace)
    AND has_function_privilege('anon',
          (SELECT oid FROM pg_proc WHERE proname='get_promo_sales_ranking' AND pronamespace='public'::regnamespace LIMIT 1),'EXECUTE');

  -- (5b) NOVO v5: fn_global_search — anon revogado de proposito (20261119094500:59).
  RETURN QUERY
  SELECT 'public.fn_global_search', 'function'::text,
         'VAZAMENTO: anon executa busca global (revogada em 20261119094500)'::text
  WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname='fn_global_search' AND pronamespace='public'::regnamespace)
    AND has_function_privilege('anon',
          (SELECT oid FROM pg_proc WHERE proname='fn_global_search' AND pronamespace='public'::regnamespace LIMIT 1),'EXECUTE');

  -- (6) Views criticas devem ser SECURITY DEFINER (security_invoker=false).
  --     v5: saem as 3 que sao invoker por decisao explicita (P06 20261117073000);
  --     elas passam para o bloco 9, no sentido correto.
  RETURN QUERY
  SELECT 'public.'||v.nm, 'view'::text, 'RISCO: view sensivel com security_invoker=true'::text
  FROM (VALUES ('v_products_public'),('v_suppliers_public'),
               ('v_variant_sale_prices_public'),
               ('v_tabela_preco_gravacao_oficial_public'),  -- NOVO v3
               ('v_kit_component_media_public'),
               ('v_product_compositions_public')) v(nm)
  WHERE to_regclass('public.'||v.nm) IS NOT NULL
    AND COALESCE((SELECT option_value FROM pg_options_to_table(
        (SELECT reloptions FROM pg_class WHERE relname=v.nm AND relnamespace='public'::regnamespace))
      WHERE option_name='security_invoker'), 'false') = 'true';

  -- (7) product_variants anon deve ter politica com is_active filter
  RETURN QUERY
  SELECT 'public.product_variants', 'rls_policy'::text,
         'RISCO: politica anon sem filtro is_active (202 variantes inativas expostas)'::text
  WHERE EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='product_variants'
      AND cmd IN ('SELECT','ALL')
      AND 'anon'=ANY(roles)
      AND qual='true'
  );

  -- (8) NOVO v5: objetos que NAO podem ser legiveis por anon de forma alguma
  --     (tabela OU coluna). Saíram do bloco (1) porque o fechamento foi decidido:
  --       mockup_approval_links      -> 20261008230000
  --       internal/analytics matviews -> leitura so por views DEFINER
  RETURN QUERY
  WITH fechado(sch, nm) AS (VALUES
    ('public','mockup_approval_links'),
    ('internal','mv_product_leaf_category'),
    ('analytics','mv_product_compositions')
  )
  SELECT fechado.sch||'.'||fechado.nm, 'table/view'::text,
         'VAZAMENTO: anon voltou a ler objeto fechado por decisao'::text
  FROM fechado
  WHERE to_regclass(fechado.sch||'.'||fechado.nm) IS NOT NULL
    AND (has_table_privilege('anon', (fechado.sch||'.'||fechado.nm)::regclass, 'SELECT')
         OR EXISTS (
           SELECT 1 FROM pg_attribute a
           WHERE a.attrelid = (fechado.sch||'.'||fechado.nm)::regclass
             AND a.attnum > 0 AND NOT a.attisdropped
             AND has_column_privilege('anon', a.attrelid, a.attnum, 'SELECT')
         ));

  -- (9) NOVO v5: views de catalogo que DEVEM ser security_invoker=true.
  --     Com invoker=true elas respeitam as policies das tabelas-base (P06,
  --     20261117073000) e dependem de anon EXECUTE em fn_product_active_for_rls
  --     (garantido pelo bloco 2). Voltar para definer re-expoe a base mascarada.
  RETURN QUERY
  SELECT 'public.'||v.nm, 'view'::text,
         'RISCO: view de catalogo invoker-by-design voltou a definer (re-expoe RLS)'::text
  FROM (VALUES ('v_kit_component_print_areas_public'),
               ('v_product_properties_public'),('v_product_tags_public')) v(nm)
  WHERE to_regclass('public.'||v.nm) IS NOT NULL
    AND COALESCE((SELECT option_value FROM pg_options_to_table(
        (SELECT reloptions FROM pg_class WHERE relname=v.nm AND relnamespace='public'::regnamespace))
      WHERE option_name='security_invoker'), 'false') <> 'true';
END $$;


ALTER FUNCTION "public"."fn_verify_anon_catalog_grants"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."fn_verify_anon_catalog_grants"() IS 'Tripwire anti-regressao v5 (2026-11-25). Cobre: 41 objetos obrigatorios (grant de tabela OU de coluna), 5 RPCs anon (4 de busca + fn_product_active_for_rls, exigido pelas policies de catalogo), 22 travas de objetos sensiveis (public/13 da etapa 008 + mockup_approval_links + 2 matviews internas), pg_stat_statements, 2 funcoes proibidas para anon (ranking de vendas e fn_global_search), 6 views DEFINER, 3 views invoker-by-design e a policy is_active de product_variants. 0 linhas = saudavel.';



CREATE OR REPLACE FUNCTION "public"."fn_video_link"("p_queue_id" "uuid", "p_youtube_id" "text", "p_cf_stream_uid" "text", "p_url_hls" "text", "p_url_thumbnail" "text", "p_url_embed" "text", "p_duration_seconds" integer DEFAULT NULL::integer) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_supplier text;
  v_result   jsonb;
BEGIN
  SELECT source_supplier INTO v_supplier
  FROM video_import_queue
  WHERE id = p_queue_id;
  
  IF v_supplier IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'queue_id not found: ' || p_queue_id::text);
  END IF;
  
  CASE LOWER(v_supplier)
    WHEN 'xbz' THEN
      v_result := fn_xbz_link_video(p_queue_id, p_youtube_id, p_cf_stream_uid, p_url_hls, p_url_thumbnail, p_url_embed, p_duration_seconds);
    WHEN 'asia' THEN
      v_result := fn_asia_link_video(p_queue_id, p_youtube_id, p_cf_stream_uid, p_url_hls, p_url_thumbnail, p_url_embed, p_duration_seconds);
    WHEN 'somarcas' THEN
      v_result := fn_sm_link_video(p_queue_id, p_youtube_id, p_cf_stream_uid, p_url_hls, p_url_thumbnail, p_url_embed, p_duration_seconds);
    WHEN 'spot' THEN
      v_result := fn_spot_link_video(p_queue_id, p_youtube_id, p_cf_stream_uid, p_url_hls, p_url_thumbnail, p_url_embed, p_duration_seconds);
    ELSE
      RETURN jsonb_build_object('ok', false, 'error', 'unknown supplier: ' || v_supplier);
  END CASE;
  
  RETURN v_result || jsonb_build_object('dispatched_to', v_supplier);
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_catalog_bestseller_page"("p_sort" "text" DEFAULT 'best-seller-supplier'::"text", "p_limit" integer DEFAULT 500, "p_offset" integer DEFAULT 0) RETURNS SETOF "public"."v_products_public"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
DECLARE
  v_limit  integer := GREATEST(COALESCE(p_limit, 500), 0);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_sql    text;
BEGIN
  IF p_sort = 'best-seller-supplier' THEN
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      LEFT JOIN public.mv_product_intelligence mi ON mi.product_id = vp.id
      WHERE vp.active = true
      ORDER BY COALESCE(mi.turnover_score, 0) DESC NULLS LAST, vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;

  ELSIF p_sort = 'best-seller-promo' THEN
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      LEFT JOIN (
        SELECT product_id AS pid, sum(COALESCE(quantity, 1)) AS promo_qty
        FROM public.quote_items
        WHERE product_id IS NOT NULL
        GROUP BY product_id
      ) qs ON qs.pid = vp.id
      WHERE vp.active = true
      ORDER BY
        COALESCE(qs.promo_qty, 0) DESC NULLS LAST,
        COALESCE(vp.is_bestseller, false) DESC,
        vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;

  ELSE
    v_sql := '
      SELECT vp.*
      FROM public.v_products_public vp
      WHERE vp.active = true
      ORDER BY vp.name ASC, vp.id ASC
      LIMIT ' || v_limit || ' OFFSET ' || v_offset;
  END IF;

  RETURN QUERY EXECUTE v_sql;
END;
$$;


RESET check_function_bodies;
ALTER FUNCTION public.fn_assert_public_contract() OWNER TO postgres;
ALTER FUNCTION public.fn_run_smoke_tests() OWNER TO postgres;
ALTER FUNCTION public.fn_verify_anon_catalog_grants() OWNER TO postgres;
ALTER FUNCTION public.get_catalog_bestseller_page(text, integer, integer) OWNER TO postgres;
-- ACLs de EXECUTE do baseline (117719-117720, 120406-120407, 121638-121640, 122128-122131)
REVOKE ALL ON FUNCTION public.fn_assert_public_contract() FROM PUBLIC;
GRANT ALL ON FUNCTION public.fn_assert_public_contract() TO service_role;
REVOKE ALL ON FUNCTION public.fn_run_smoke_tests() FROM PUBLIC;
GRANT ALL ON FUNCTION public.fn_run_smoke_tests() TO service_role;
REVOKE ALL ON FUNCTION public.fn_verify_anon_catalog_grants() FROM PUBLIC;
GRANT ALL ON FUNCTION public.fn_verify_anon_catalog_grants() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_catalog_bestseller_page(text, integer, integer) TO authenticated, service_role, anon;

-- Dados sinteticos: 2 ativos, 1 inativo
INSERT INTO public.products (id, name, sku, sku_promo, supplier_reference, supplier_id, slug, is_active, is_deleted, active, cost_price, sale_price, stock_quantity, ncm_code, short_description)
VALUES
 ('00000000-0000-0000-0000-000000000001','Caneta A','SKU-A','SKU-A','FORN-REF-A','00000000-0000-0000-0000-0000000000f1','caneta-a',true,false,true,7.5,12.9,100,'96081000','curta'),
 ('00000000-0000-0000-0000-000000000002','Caneca B','SKU-B','SKU-B','FORN-REF-B','00000000-0000-0000-0000-0000000000f1','caneca-b',true,false,true,9.1,19.9,50,'69120000','curta'),
 ('00000000-0000-0000-0000-000000000003','Inativo C','SKU-C','SKU-C','FORN-REF-C','00000000-0000-0000-0000-0000000000f1','inativo-c',false,false,false,1,2,0,'0','curta');
