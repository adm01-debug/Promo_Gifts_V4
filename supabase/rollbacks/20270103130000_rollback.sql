-- Rollback de 20270103130000_views_que_so_existiam_no_banco
-- As tres views ja existiam no banco antes desta migration: o rollback devolve o texto com que rodavam e
-- nao apaga nenhuma delas. Os privilegios lidos na producao (2026-12-31): anon e authenticated com SELECT,
-- service_role com ALL.

CREATE OR REPLACE VIEW public.vw_products_packaging_info WITH (security_invoker = true) AS
SELECT p.id, p.sku, p.supplier_reference, p.name, p.product_type, p.shape_type, p.height_cm, p.width_cm,
    p.length_cm, p.diameter_cm, p.weight_g,
    CASE p.shape_type
        WHEN 'cylindrical'::text THEN ((('ø'::text || COALESCE(p.diameter_cm::text, '?'::text)) || 'x'::text) || COALESCE(p.height_cm::text, '?'::text)) || 'cm'::text
        ELSE ((((COALESCE(p.width_cm::text, '?'::text) || 'x'::text) || COALESCE(p.height_cm::text, '?'::text)) || 'x'::text) || COALESCE(p.length_cm::text, '?'::text)) || 'cm'::text
    END AS dimensoes,
    (EXISTS ( SELECT 1 FROM product_included_packagings pip WHERE pip.product_id = p.id AND pip.active = true)) AS tem_embalagem_inclusa,
    ( SELECT count(*) AS count FROM product_included_packagings pip WHERE pip.product_id = p.id AND pip.active = true) AS qtd_inclusas,
    ( SELECT count(*) AS count FROM product_packaging_compatibility ppc WHERE ppc.product_id = p.id AND ppc.active = true) AS qtd_compativeis,
    p.supplier_id, s.name AS fornecedor,
    CASE WHEN auth.role() = ANY (ARRAY['authenticated'::text, 'service_role'::text]) THEN p.cost_price ELSE NULL::numeric END::numeric(10,2) AS cost_price,
    p.is_active AS active
   FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.product_type = 'product'::text;

CREATE OR REPLACE VIEW public.vw_packagings_catalog WITH (security_invoker = true) AS
SELECT p.id, p.sku, p.supplier_reference, p.name, p.internal_height_cm, p.internal_width_cm, p.internal_length_cm,
    p.height_cm AS ext_height, p.width_cm AS ext_width, p.length_cm AS ext_length, p.packaging_material, p.weight_g,
    p.supplier_id, s.name AS fornecedor,
    CASE WHEN auth.role() = ANY (ARRAY['authenticated'::text, 'service_role'::text]) THEN p.cost_price ELSE NULL::numeric END::numeric(10,2) AS cost_price,
    ( SELECT count(*) AS count FROM product_packaging_compatibility ppc WHERE ppc.packaging_id = p.id AND ppc.active = true) AS qtd_produtos_compativeis
   FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.product_type = 'packaging'::text AND p.is_active = true;

CREATE OR REPLACE VIEW public.vw_product_novelties_active WITH (security_invoker = true) AS
SELECT pn.id AS novelty_id, pn.product_id, pn.supplier_id, pn.supplier_code, pn.supplier_product_code, pn.source,
    pn.detected_at, pn.expires_at, pn.is_active, pn.is_highlighted, pn.notes, pn.created_at AS novelty_created_at,
    pn.updated_at AS novelty_updated_at, p.name AS product_name, p.sku AS product_sku, p.supplier_reference,
    p.primary_image_url, p.sale_price,
    CASE WHEN auth.role() = ANY (ARRAY['authenticated'::text, 'service_role'::text]) THEN p.cost_price ELSE NULL::numeric END::numeric(10,2) AS cost_price,
    p.stock_quantity, p.is_active AS product_active, p.is_stockout, p.created_at AS product_created_at,
    CASE WHEN pn.expires_at IS NULL THEN NULL::integer ELSE EXTRACT(day FROM pn.expires_at - now())::integer END AS days_remaining,
    CASE WHEN pn.expires_at IS NOT NULL AND (pn.expires_at - now()) < '7 days'::interval THEN true ELSE false END AS expiring_soon
   FROM product_novelties pn JOIN products p ON p.id = pn.product_id
  WHERE pn.is_active = true AND (pn.expires_at IS NULL OR pn.expires_at > now()) AND p.is_active = true AND p.is_stockout = false AND p.sale_price IS NOT NULL AND p.sale_price > 0::numeric AND p.primary_image_url IS NOT NULL AND p.primary_image_url <> ''::text;
