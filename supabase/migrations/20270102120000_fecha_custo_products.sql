-- Fecha products.cost_price (e o custo na camada Prata) para o usuário logado comum.
--
-- Rollback: supabase/rollbacks/20270102120000_rollback.sql
--
-- Continuação da 20270102110000. Estado lido no contexto gerado do banco em 2026-12-25 (commit
-- 74e302f8): `authenticated` tem SELECT de tabela em products e a policy libera todo produto
-- ativo, então um vendedor lê cost_price direto na tabela ou por 13 views INVOKER, mesmo sem
-- tela mostrar. Decisão do dono (16/12/2026): custo não vai a usuário logado comum; o acesso é
-- por coluna.
--
-- ORDEM: aplicar só com o front desta PR em produção. Antes dela, salvar produto devolve a linha
-- inteira (select *) e passa a dar permission denied.
--
-- ATENÇÃO: coluna nova em products não fica legível para authenticated sozinha. A migration que
-- criar a coluna precisa de GRANT SELECT (coluna) ON public.products TO authenticated.

-- 1. Custo por produto para quem pode ver: supervisor+, service_role e conexão direta (cron,
--    psql). Uma chamada por consulta; outros papéis recebem zero linha e a view mostra NULL.
CREATE OR REPLACE FUNCTION public.fn_custos_visiveis()
 RETURNS TABLE(product_id uuid, cost_price numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER ROWS 10000
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT p.id, p.cost_price
  FROM public.products p
  WHERE (SELECT session_user <> 'authenticator'
             OR auth.role() = 'service_role'
             OR public.is_supervisor_or_above((SELECT auth.uid())));
$function$;

REVOKE ALL ON FUNCTION public.fn_custos_visiveis() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_custos_visiveis() TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_custos_visiveis() IS
  'Custo por produto para as views INVOKER. Exige supervisor+; outros papeis recebem zero linha.';

-- 2. Views que liam products.cost_price: mesmas colunas e tipos, custo vindo da função acima.
CREATE OR REPLACE VIEW public.v_compras_catalogo WITH (security_invoker = on) AS
SELECT p.id AS pim_product_id,
    v.id AS pim_variant_id,
    p.sku,
    p.sku_promo,
    p.name,
    p.supplier_id,
    s.code AS supplier_code,
    s.name AS supplier_name,
    COALESCE(v.supplier_sku, p.supplier_reference) AS supplier_reference,
    p.supplier_external_id,
    c_.cost_price::numeric(10,2) AS cost_price,
    p.sale_price,
    p.suggested_price,
    p.ipi_rate,
    p.ncm_code,
    p.min_quantity,
    p.min_order_quantity,
    s.min_order_value,
    COALESCE(v.stock_quantity, p.stock_quantity) AS stock_quantity,
    p.is_stockout,
    p.last_stock_update_at,
    p.xbz_stock_reliability_text,
    v.color_id,
    v.color_name,
    v.color_code,
    v.color_hex,
    v.size_code,
    p.primary_image_url AS image_url,
    p.lead_time_days,
    p.price_updated_at,
    p.price_verified_at,
    p.price_freshness_threshold_days,
    p.updated_at
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     JOIN suppliers s ON s.id = p.supplier_id
     LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
  WHERE p.is_active AND NOT COALESCE(p.is_deleted, false) AND s.active AND s.is_product_supplier;

CREATE OR REPLACE VIEW public.v_db_health_audit WITH (security_invoker = true) AS
SELECT 'B02_quote_markup_nao_persistido'::text AS check_id,
    count(*) AS total_issues,
    'negotiation_markup_percent=0 mas total > subtotal sem frete/imposto/desconto'::text AS descricao,
    'HIGH'::text AS severidade
   FROM quotes
  WHERE quotes.negotiation_markup_percent = 0::numeric AND quotes.total > quotes.subtotal AND abs(COALESCE(quotes.shipping_cost, 0::numeric)) < 0.01 AND abs(COALESCE(quotes.tax_amount, 0::numeric)) < 0.01 AND abs(COALESCE(quotes.discount_amount, 0::numeric)) < 0.01
UNION ALL
 SELECT 'B04_produto_ativo_sem_preco'::text AS check_id,
    count(*) AS total_issues,
    'Produto is_active=true sem cost_price nem sale_price'::text AS descricao,
    'MEDIUM'::text AS severidade
   FROM products
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = products.id
  WHERE c_.cost_price IS NULL AND products.sale_price IS NULL AND products.is_active = true AND (products.is_deleted IS NULL OR products.is_deleted = false)
UNION ALL
 SELECT 'B05_produto_category_inconsistente'::text AS check_id,
    count(*) AS total_issues,
    'category_id != main_category_id (verificar se esperado)'::text AS descricao,
    'INFO'::text AS severidade
   FROM products
  WHERE products.category_id IS NOT NULL AND products.main_category_id IS NOT NULL AND products.category_id <> products.main_category_id
UNION ALL
 SELECT 'B03_smoke_tests_runs_arquivada'::text AS check_id,
    0 AS total_issues,
    'smoke_tests_runs movida para schema archive em 2026-06-15. Ativa: smoke_test_runs (sem s).'::text AS descricao,
    'INFO'::text AS severidade
UNION ALL
 SELECT 'B06_quote_item_subtotal_formula'::text AS check_id,
    count(*) AS total_issues,
    'subtotal != (unit_price * qty + personalization_cost)'::text AS descricao,
    'CRITICAL'::text AS severidade
   FROM quote_items
  WHERE abs(quote_items.subtotal - (quote_items.unit_price * quote_items.quantity::numeric - COALESCE(quote_items.discount_amount, 0::numeric) + COALESCE(quote_items.personalization_cost, 0::numeric))) > 0.01;

CREATE OR REPLACE VIEW public.v_products_complete WITH (security_invoker = true) AS
SELECT p.id AS product_id,
    p.name AS product_name,
    p.sku,
    p.description,
    c_.cost_price::numeric(10,2) AS cost_price,
    p.is_active AS product_active,
    p.organization_id,
    c.id AS category_id,
    c.name AS category_name,
    c.level AS category_level,
    c.full_path_readable AS category_path,
    cp.name AS parent_category_name,
    ( SELECT string_agg(mt.name::text || COALESCE((' ('::text || pm.part::text) || ')'::text, ''::text), ', '::text ORDER BY pm.sort_order) AS string_agg
           FROM product_materials pm
             JOIN material_types mt ON mt.id = pm.material_id
          WHERE pm.product_id = p.id) AS materials_list,
    (( SELECT count(*) AS count
           FROM product_materials pm
          WHERE pm.product_id = p.id))::integer AS materials_count,
    (( SELECT count(*) AS count
           FROM product_category_assignments pca
          WHERE pca.product_id = p.id AND pca.is_primary = false))::integer AS secondary_categories_count,
    p.created_at,
    p.updated_at
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     LEFT JOIN categories c ON c.id = p.main_category_id
     LEFT JOIN categories cp ON cp.id = c.parent_id;

CREATE OR REPLACE VIEW public.v_products_kit_builder WITH (security_invoker = true) AS
SELECT id,
    sku,
    name,
    description,
    product_type,
    c_.cost_price::numeric(10,2) AS cost_price,
    stock_quantity,
    colors,
    images,
    is_active,
    length_cm,
    width_cm,
    height_cm,
    internal_length_cm,
    internal_width_cm,
    internal_height_cm,
        CASE
            WHEN product_type = 'packaging'::text THEN round(COALESCE(internal_length_cm, 0::numeric) * COALESCE(internal_width_cm, 0::numeric) * COALESCE(internal_height_cm, 0::numeric) / 1000::numeric, 2)
            ELSE round(COALESCE(length_cm, 0::numeric) * COALESCE(width_cm, 0::numeric) * COALESCE(height_cm, 0::numeric) / 1000::numeric, 2)
        END AS volume_liters,
        CASE
            WHEN product_type = 'packaging'::text THEN concat(internal_length_cm, ' × ', internal_width_cm, ' × ', internal_height_cm, ' cm')
            ELSE concat(length_cm, ' × ', width_cm, ' × ', height_cm, ' cm')
        END AS dimensions_display
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
  WHERE is_active = true;

CREATE OR REPLACE VIEW public.vw_products_packaging_info WITH (security_invoker = true) AS
SELECT p.id,
    p.sku,
    p.supplier_reference,
    p.name,
    p.product_type,
    p.shape_type,
    p.height_cm,
    p.width_cm,
    p.length_cm,
    p.diameter_cm,
    p.weight_g,
        CASE p.shape_type
            WHEN 'cylindrical'::text THEN ((('ø'::text || COALESCE(p.diameter_cm::text, '?'::text)) || 'x'::text) || COALESCE(p.height_cm::text, '?'::text)) || 'cm'::text
            ELSE ((((COALESCE(p.width_cm::text, '?'::text) || 'x'::text) || COALESCE(p.height_cm::text, '?'::text)) || 'x'::text) || COALESCE(p.length_cm::text, '?'::text)) || 'cm'::text
        END AS dimensoes,
    (EXISTS ( SELECT 1
           FROM product_included_packagings pip
          WHERE pip.product_id = p.id AND pip.active = true)) AS tem_embalagem_inclusa,
    ( SELECT count(*) AS count
           FROM product_included_packagings pip
          WHERE pip.product_id = p.id AND pip.active = true) AS qtd_inclusas,
    ( SELECT count(*) AS count
           FROM product_packaging_compatibility ppc
          WHERE ppc.product_id = p.id AND ppc.active = true) AS qtd_compativeis,
    p.supplier_id,
    s.name AS fornecedor,
    c_.cost_price::numeric(10,2) AS cost_price,
    p.is_active AS active
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     LEFT JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.product_type = 'product'::text;

CREATE OR REPLACE VIEW public.vw_packagings_catalog WITH (security_invoker = true) AS
SELECT p.id,
    p.sku,
    p.supplier_reference,
    p.name,
    p.internal_height_cm,
    p.internal_width_cm,
    p.internal_length_cm,
    p.height_cm AS ext_height,
    p.width_cm AS ext_width,
    p.length_cm AS ext_length,
    p.packaging_material,
    p.weight_g,
    p.supplier_id,
    s.name AS fornecedor,
    c_.cost_price::numeric(10,2) AS cost_price,
    ( SELECT count(*) AS count
           FROM product_packaging_compatibility ppc
          WHERE ppc.packaging_id = p.id AND ppc.active = true) AS qtd_produtos_compativeis
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     LEFT JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.product_type = 'packaging'::text AND p.is_active = true;

CREATE OR REPLACE VIEW public.vw_product_novelties_active WITH (security_invoker = true) AS
SELECT pn.id AS novelty_id,
    pn.product_id,
    pn.supplier_id,
    pn.supplier_code,
    pn.supplier_product_code,
    pn.source,
    pn.detected_at,
    pn.expires_at,
    pn.is_active,
    pn.is_highlighted,
    pn.notes,
    pn.created_at AS novelty_created_at,
    pn.updated_at AS novelty_updated_at,
    p.name AS product_name,
    p.sku AS product_sku,
    p.supplier_reference,
    p.primary_image_url,
    p.sale_price,
    c_.cost_price::numeric(10,2) AS cost_price,
    p.stock_quantity,
    p.is_active AS product_active,
    p.is_stockout,
    p.created_at AS product_created_at,
        CASE
            WHEN pn.expires_at IS NULL THEN NULL::integer
            ELSE EXTRACT(day FROM pn.expires_at - now())::integer
        END AS days_remaining,
        CASE
            WHEN pn.expires_at IS NOT NULL AND (pn.expires_at - now()) < '7 days'::interval THEN true
            ELSE false
        END AS expiring_soon
   FROM product_novelties pn
     JOIN products p ON p.id = pn.product_id
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
  WHERE pn.is_active = true AND (pn.expires_at IS NULL OR pn.expires_at > now()) AND p.is_active = true AND p.is_stockout = false AND p.sale_price IS NOT NULL AND p.sale_price > 0::numeric AND p.primary_image_url IS NOT NULL AND p.primary_image_url <> ''::text;

CREATE OR REPLACE VIEW public.vw_product_all_packaging_options WITH (security_invoker = true) AS
SELECT p.id AS product_id,
    p.sku AS product_sku,
    p.name AS product_name,
    'INCLUSA'::text AS tipo_embalagem,
    pip.id AS embalagem_id,
    NULL::character varying(50) AS embalagem_sku,
    pip.name AS embalagem_nome,
    pip.material AS embalagem_material,
    pip.color AS embalagem_cor,
    pip.has_inner_cradle AS tem_berco,
    pip.weight_g AS embalagem_peso_g,
    pip.internal_height_cm,
    pip.internal_width_cm,
    pip.internal_length_cm,
    pip.external_height_cm,
    pip.external_width_cm,
    pip.external_length_cm,
    pip.can_be_disabled,
    pip.can_be_customized,
    0::numeric(10,2) AS preco_adicional,
    'Inclusa no produto'::text AS preco_info,
    NULL::character varying(20) AS fit_rating,
    NULL::numeric(6,2) AS folga_minima_mm,
    true AS mesmo_fornecedor,
    true AS is_recommended,
    0 AS ordem_exibicao
   FROM products p
     JOIN product_included_packagings pip ON pip.product_id = p.id AND pip.active = true
  WHERE p.product_type = 'product'::text AND p.is_active = true
UNION ALL
 SELECT p.id AS product_id,
    p.sku AS product_sku,
    p.name AS product_name,
        CASE ppc.compatibility_source
            WHEN 'supplier_indicated'::text THEN 'OPCIONAL (Fornecedor)'::text
            WHEN 'dimension_calculated'::text THEN 'OPCIONAL (Calculada)'::text
            ELSE 'OPCIONAL (Manual)'::text
        END AS tipo_embalagem,
    pkg.id AS embalagem_id,
    pkg.sku AS embalagem_sku,
    pkg.name AS embalagem_nome,
    pkg.packaging_material AS embalagem_material,
    NULL::character varying(50) AS embalagem_cor,
    NULL::boolean AS tem_berco,
    pkg.weight_g AS embalagem_peso_g,
    pkg.internal_height_cm,
    pkg.internal_width_cm,
    pkg.internal_length_cm,
    pkg.height_cm AS external_height_cm,
    pkg.width_cm AS external_width_cm,
    pkg.length_cm AS external_length_cm,
    true AS can_be_disabled,
    true AS can_be_customized,
    CASE WHEN c_.product_id IS NOT NULL THEN COALESCE(c_.cost_price, 0::numeric) END AS preco_adicional,
    CASE WHEN c_.product_id IS NOT NULL THEN concat('+ R$ ', COALESCE(c_.cost_price::numeric(10,2)::text, '0,00'::text)) ELSE 'Sob consulta'::text END AS preco_info,
    ppc.fit_rating,
    ppc.fit_gap_min_mm AS folga_minima_mm,
    ppc.is_same_supplier AS mesmo_fornecedor,
    ppc.is_recommended,
        CASE
            WHEN ppc.is_recommended THEN 1
            WHEN ppc.is_same_supplier THEN 2
            WHEN ppc.fit_rating::text = 'tight'::text THEN 3
            WHEN ppc.fit_rating::text = 'good'::text THEN 4
            ELSE 5
        END AS ordem_exibicao
   FROM products p
     JOIN product_packaging_compatibility ppc ON ppc.product_id = p.id AND ppc.active = true
     JOIN products pkg ON pkg.id = ppc.packaging_id AND pkg.is_active = true
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = pkg.id
  WHERE p.product_type = 'product'::text AND p.is_active = true
  ORDER BY 1, 26, 20;

CREATE OR REPLACE VIEW public.vw_product_notebook_complete WITH (security_invoker = true) AS
SELECT p.id AS product_id,
    p.name AS product_name,
    p.sku,
        CASE
            WHEN can_view_all_sales() THEN c_.cost_price::numeric(10,2)
            ELSE NULL::numeric(10,2)
        END AS cost_price,
    p.is_active,
    s.name AS supplier_name,
    pf.code AS format_code,
    pf.name AS format_name,
    pf.width_cm,
    pf.height_cm,
    pr.code AS ruling_code,
    pr.name AS ruling_name,
    pw.weight_gsm,
    pw.description AS weight_description,
    pc.code AS paper_color_code,
    pc.name AS paper_color_name,
    pns.sheet_count,
    bt.code AS binding_code,
    bt.name_pt AS binding_name,
    bc.code AS binding_color_code,
    bc.name AS binding_color_name,
    ct.code AS cover_type_code,
    ct.name AS cover_type_name,
    cm.code AS cover_material_code,
    cm.name AS cover_material_name,
    cm.is_eco_friendly,
    cf.code AS cover_finish_code,
    cf.name AS cover_finish_name,
    pns.source_supplier,
    pns.confidence_score,
    pns.manually_reviewed,
    pns.created_at AS spec_created_at,
    pns.updated_at AS spec_updated_at,
    COALESCE(array_agg(nf.code ORDER BY nf.display_order) FILTER (WHERE nf.code IS NOT NULL), ARRAY[]::text[]::character varying[]) AS feature_codes,
    COALESCE(array_agg(nf.name ORDER BY nf.display_order) FILTER (WHERE nf.name IS NOT NULL), ARRAY[]::text[]::character varying[]) AS feature_names
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     JOIN v_suppliers_public s ON s.id = p.supplier_id
     JOIN product_notebook_specs pns ON pns.product_id = p.id
     LEFT JOIN paper_formats pf ON pf.id = pns.paper_format_id
     LEFT JOIN paper_rulings pr ON pr.id = pns.paper_ruling_id
     LEFT JOIN paper_weights pw ON pw.id = pns.paper_weight_id
     LEFT JOIN paper_colors pc ON pc.id = pns.paper_color_id
     LEFT JOIN binding_types bt ON bt.id = pns.binding_type_id
     LEFT JOIN binding_colors bc ON bc.id = pns.binding_color_id
     LEFT JOIN cover_types ct ON ct.id = pns.cover_type_id
     LEFT JOIN cover_materials cm ON cm.id = pns.cover_material_id
     LEFT JOIN cover_finishes cf ON cf.id = pns.cover_finish_id
     LEFT JOIN product_notebook_features pnf ON pnf.product_id = p.id
     LEFT JOIN notebook_features nf ON nf.id = pnf.feature_id
  GROUP BY p.id, p.name, p.sku, c_.cost_price, p.is_active, s.name, pf.code, pf.name, pf.width_cm, pf.height_cm, pr.code, pr.name, pw.weight_gsm, pw.description, pc.code, pc.name, pns.sheet_count, bt.code, bt.name_pt, bc.code, bc.name, ct.code, ct.name, cm.code, cm.name, cm.is_eco_friendly, cf.code, cf.name, pns.source_supplier, pns.confidence_score, pns.manually_reviewed, pns.created_at, pns.updated_at;

CREATE OR REPLACE VIEW public.vw_products_commercial_packing WITH (security_invoker = true) AS
SELECT p.id,
    p.sku,
    p.name,
    p.slug,
    p.packing_type,
    p.packing_classification,
    p.has_gift_box,
    p.sale_price,
        CASE
            WHEN can_view_all_sales() THEN c_.cost_price::numeric(10,2)
            ELSE NULL::numeric(10,2)
        END AS cost_price,
    p.category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    p.supplier_id,
    s.name AS supplier_name,
    p.primary_image_url AS image_url,
    p.is_active,
    p.is_new,
        CASE
            WHEN p.packing_type::text ~~* '%caixa%'::text THEN 'box'::text
            WHEN p.packing_type::text ~~* '%estojo%'::text THEN 'case'::text
            WHEN p.packing_type::text ~~* '%bolsa%'::text THEN 'pouch'::text
            ELSE 'other'::text
        END AS packing_icon,
        CASE
            WHEN p.packing_type::text ~~* '%oferta%'::text OR p.packing_type::text ~~* '%presente%'::text THEN true
            ELSE false
        END AS is_gift_ready
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     LEFT JOIN categories c ON p.category_id = c.id
     LEFT JOIN v_suppliers_public s ON p.supplier_id = s.id
  WHERE p.packing_classification::text = 'commercial'::text AND p.is_active = true AND can_view_all_sales();

CREATE OR REPLACE VIEW public.vw_somarcas_materials WITH (security_invoker = true) AS
SELECT mt.name::text AS material,
    mg.name AS grupo_material,
    count(DISTINCT p.id) AS total_produtos,
    sum(
        CASE
            WHEN pv.stock_quantity > 0 THEN 1
            ELSE 0
        END) AS produtos_com_estoque,
    COALESCE(sum(pv.stock_quantity), 0::bigint) AS estoque_total,
    round(avg(pm.percentage), 1) AS percentual_medio,
    min(c_.cost_price::numeric(10,2)) AS preco_min,
    max(c_.cost_price::numeric(10,2)) AS preco_max,
    round(avg(c_.cost_price), 2) AS preco_medio
   FROM product_materials pm
     JOIN material_types mt ON mt.id = pm.material_id
     JOIN material_groups mg ON mg.id = mt.group_id
     JOIN products p ON p.id = pm.product_id
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = true
  WHERE pm.is_active = true AND p.is_active = true AND p.supplier_id = '841cd690-210a-422a-908c-7676828db272'::uuid
  GROUP BY mt.name, mg.name
  ORDER BY (count(DISTINCT p.id)) DESC;

CREATE OR REPLACE VIEW public.vw_spot_price_alerts WITH (security_invoker = true) AS
SELECT spr.supplier_sku,
    spr.raw_data ->> 'Name'::text AS name,
    spr.raw_data ->> 'Price1'::text AS price1_raw,
    spr.raw_data ->> '_price_alert'::text AS price_alert,
    c_.cost_price::numeric(10,2) AS gold_cost_price,
    p.sale_price AS gold_sale_price,
    p.is_active,
    spr.updated_at
   FROM supplier_products_raw spr
     JOIN suppliers s ON s.id = spr.supplier_id
     JOIN products p ON p.id = spr.product_id
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
  WHERE s.code = 'STRICKER'::text AND ((spr.raw_data ->> 'Price1'::text) IS NULL OR ((spr.raw_data ->> 'Price1'::text)::numeric) = 0::numeric OR spr.raw_data ? '_price_alert'::text);

CREATE OR REPLACE VIEW public.vw_xbz_produtos_sem_imagem WITH (security_invoker = true) AS
SELECT p.id AS product_id,
    p.supplier_reference,
    p.sku,
    p.name,
    p.stock_quantity,
    c_.cost_price::numeric(10,2) AS cost_price,
    p.sale_price,
    p.is_active,
    p.created_at::date AS criado_em,
    p.updated_at::date AS atualizado_em,
    COALESCE(spr.raw_data ->> 'ImageLink'::text, '(sem Bronze)'::text) AS image_link_bronze,
    COALESCE(spr.site_status::text, 'sem_bronze'::text) AS site_status_bronze,
        CASE
            WHEN p.stock_quantity > 10000 THEN '🔴 CRÍTICO (>10k un)'::text
            WHEN p.stock_quantity > 1000 THEN '🟡 ALTO (>1k un)'::text
            WHEN p.stock_quantity > 100 THEN '🟢 MÉDIO (>100 un)'::text
            ELSE '⚪ BAIXO (≤100 un)'::text
        END AS prioridade,
        CASE
            WHEN p.supplier_reference::text ~~* 'TESTE%'::text THEN 'Produto de teste — ignorar'::text
            WHEN p.supplier_reference::text ~~* '%CARGA PARK%'::text THEN 'Produto especial — sem imagem na API'::text
            WHEN p.supplier_reference IS NULL THEN 'XBZ-MANUAL — imagem requer upload manual'::text
            ELSE 'ImageLink vazio no feed XBZ — solicitar ao fornecedor'::text
        END AS observacao
   FROM products p
     LEFT JOIN public.fn_custos_visiveis() c_ ON c_.product_id = p.id
     JOIN suppliers s ON s.id = p.supplier_id
     LEFT JOIN LATERAL ( SELECT spr2.raw_data,
            spr2.site_status
           FROM supplier_products_raw spr2
          WHERE spr2.product_id = p.id AND spr2.supplier_id = 'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid
          ORDER BY spr2.updated_at DESC
         LIMIT 1) spr ON true
  WHERE p.is_active = true AND s.name ~~* '%XBZ%'::text AND p.primary_image_url IS NULL
  ORDER BY p.stock_quantity DESC;

-- 3. JSON-LD público: usava o custo como preço quando faltava o preço de venda.
CREATE OR REPLACE FUNCTION public.generate_product_jsonld(p_product_id uuid, p_base_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_product RECORD;
  v_category_name TEXT;
  v_images JSONB;
  v_faqs JSONB;
  v_schema JSONB;
BEGIN
  SELECT id, name, description, short_description, brand, slug, sku, sale_price, stock_quantity,
         main_category_id, category_id
    INTO v_product FROM products WHERE id = p_product_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT name INTO v_category_name FROM categories
  WHERE id = COALESCE(v_product.main_category_id, v_product.category_id);

  SELECT COALESCE(jsonb_agg(url_cdn ORDER BY display_order),'[]'::jsonb) INTO v_images
  FROM product_images WHERE product_id=p_product_id AND is_active=true AND url_cdn IS NOT NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    '@type','Question','name',question,
    'acceptedAnswer',jsonb_build_object('@type','Answer','text',answer)
  ) ORDER BY display_order),'[]'::jsonb)
  INTO v_faqs FROM product_faqs WHERE product_id=p_product_id AND is_active=true;

  v_schema := jsonb_build_object(
    '@context','https://schema.org','@type','Product',
    'name',v_product.name,
    'description',COALESCE(v_product.description,v_product.short_description,v_product.name),
    'image',v_images,
    'brand',jsonb_build_object('@type','Brand','name',COALESCE(v_product.brand,'Promo Brindes')),
    'category',v_category_name,
    'url',p_base_url||'/produto/'||COALESCE(v_product.slug,v_product.id::TEXT),
    'offers',jsonb_build_object(
      '@type','Offer','priceCurrency','BRL',
      'price',COALESCE(v_product.sale_price,0),
      'availability',CASE WHEN COALESCE(v_product.stock_quantity,0)>0
        THEN 'https://schema.org/InStock' ELSE 'https://schema.org/OutOfStock' END,
      'seller',jsonb_build_object('@type','Organization','name','Promo Brindes')
    )
  );

  -- SKU (existe em products)
  IF v_product.sku IS NOT NULL THEN
    v_schema := v_schema || jsonb_build_object('sku', v_product.sku);
  END IF;
  -- NOTA: gtin/ean não existem em products — removidos

  IF jsonb_array_length(v_faqs) > 0 THEN
    v_schema := v_schema || jsonb_build_object('mainEntity', v_faqs);
  END IF;

  RETURN v_schema;
END;
$function$;

-- 4. Importação de planilha: ON CONFLICT DO UPDATE exige SELECT na coluna gravada. O custo passa
--    a ir por aqui (INVOKER: valem as policies e o UPDATE de quem importa).
CREATE OR REPLACE FUNCTION public.fn_gravar_custo_importado(p_itens jsonb)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH gravados AS (
    UPDATE public.products p
       SET cost_price = i.cost_price
      FROM jsonb_to_recordset(p_itens) AS i(sku text, cost_price numeric)
     WHERE p.sku = i.sku
       AND i.cost_price > 0
    RETURNING p.id
  )
  SELECT count(*)::integer FROM gravados;
$function$;

REVOKE ALL ON FUNCTION public.fn_gravar_custo_importado(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_gravar_custo_importado(jsonb) TO authenticated, service_role;

-- 5. Privilégio por coluna em products: todas menos cost_price.
DO $$
DECLARE v_colunas text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO v_colunas
  FROM pg_attribute
  WHERE attrelid = 'public.products'::regclass AND attnum > 0 AND NOT attisdropped
    AND attname <> 'cost_price';
  REVOKE SELECT ON TABLE public.products FROM authenticated;
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.products TO authenticated', v_colunas);
END $$;

-- 6. Prata: só o visualizador de tabelas do admin lê; a policy deixava qualquer logado.
ALTER POLICY pad_authenticated_read ON public.produtos_padronizacao
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid()))));
ALTER POLICY pad_var_authenticated_read ON public.produtos_padronizacao_variantes
  USING ((SELECT public.is_admin_or_above((SELECT auth.uid()))));

-- 7. Confere e aborta tudo se o resultado não for o esperado.
DO $$
DECLARE v_views text;
BEGIN
  IF has_column_privilege('authenticated', 'public.products', 'cost_price', 'SELECT')
     OR has_column_privilege('anon', 'public.products', 'cost_price', 'SELECT') THEN
    RAISE EXCEPTION 'products.cost_price continua legivel';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.products', 'sale_price', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.products', 'cost_price', 'UPDATE') THEN
    RAISE EXCEPTION 'leitura do catalogo ou gravacao de custo ficou bloqueada';
  END IF;
  IF has_function_privilege('anon', 'public.fn_custos_visiveis()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon executa funcao de custo';
  END IF;
  -- View INVOKER legível por authenticated que ainda leia a coluna quebraria para todo mundo.
  SELECT string_agg(DISTINCT v.oid::regclass::text, ', ') INTO v_views
  FROM pg_class v
  JOIN pg_rewrite r ON r.ev_class = v.oid
  JOIN pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid
  JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
  WHERE v.relkind = 'v'
    AND d.refobjid = 'public.products'::regclass AND a.attname = 'cost_price'
    AND lower(COALESCE((SELECT option_value FROM pg_options_to_table(v.reloptions)
                        WHERE option_name = 'security_invoker'), 'false')) IN ('true', 'on', '1', 'yes')
    AND has_table_privilege('authenticated', v.oid, 'SELECT');
  IF v_views IS NOT NULL THEN
    RAISE EXCEPTION 'views ainda leem products.cost_price: %', v_views;
  END IF;
END $$;
