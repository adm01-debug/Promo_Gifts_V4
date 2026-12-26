-- Rollback de 20270102110000_fecha_custo_variant_supplier_sources
-- Reabre o SELECT de tabela para authenticated (volta a expor o custo) e restaura as funções.
GRANT SELECT ON TABLE public.variant_supplier_sources TO authenticated;
ALTER VIEW public.vw_variant_sale_prices SET (security_invoker = true);
GRANT SELECT ON TABLE public.vw_variant_sale_prices TO authenticated;

ALTER FUNCTION public.fn_trigger_supplier_source_price() SECURITY INVOKER;
ALTER FUNCTION public.fn_trigger_supplier_source_price() SET search_path TO 'public';
GRANT EXECUTE ON FUNCTION public.fn_trigger_supplier_source_price() TO authenticated;
ALTER FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) SECURITY INVOKER;
ALTER FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) SET search_path TO 'public';
GRANT EXECUTE ON FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) TO anon;

CREATE OR REPLACE FUNCTION public.get_abc_curve(p_metric character varying DEFAULT 'revenue'::character varying, p_limit integer DEFAULT 100)
 RETURNS TABLE(rank_position integer, product_id uuid, sku character varying, name character varying, metric_value numeric, percentage numeric, cumulative_percentage numeric, abc_class character, stock_quantity integer, stock_value numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH product_metrics AS (
    SELECT
        p.id AS product_id,
        p.sku,
        p.name,
        CASE p_metric
            -- Revenue: soma de quantity * unit_price dos pedidos
            WHEN 'revenue' THEN COALESCE(
                (SELECT SUM(oi.quantity * oi.unit_price)
                 FROM order_items oi
                 WHERE oi.product_id = p.id),
                0
            )
            -- Quantity: soma de unidades vendidas
            WHEN 'quantity' THEN COALESCE(
                (SELECT SUM(oi.quantity)::NUMERIC
                 FROM order_items oi
                 WHERE oi.product_id = p.id),
                0
            )
            -- Stock Value: valor em estoque (custo da fonte ativa da variante)
            WHEN 'stock_value' THEN COALESCE(
                (SELECT SUM(pv.stock_quantity * COALESCE(src.cost_price, 0))
                 FROM product_variants pv
                 LEFT JOIN LATERAL (
                     SELECT vss.cost_price
                     FROM variant_supplier_sources vss
                     WHERE vss.variant_id = pv.id AND vss.is_active = true
                     ORDER BY vss.price_updated_at DESC NULLS LAST
                     LIMIT 1
                 ) src ON true
                 WHERE pv.product_id = p.id),
                0
            )
            ELSE 0
        END AS metric_value,
        -- Estoque total
        COALESCE(
            (SELECT SUM(pv.stock_quantity) FROM product_variants pv WHERE pv.product_id = p.id),
            0
        )::INTEGER AS stock_quantity,
        -- Valor em estoque (custo da fonte ativa da variante)
        COALESCE(
            (SELECT SUM(pv.stock_quantity * COALESCE(src.cost_price, 0))
             FROM product_variants pv
             LEFT JOIN LATERAL (
                 SELECT vss.cost_price
                 FROM variant_supplier_sources vss
                 WHERE vss.variant_id = pv.id AND vss.is_active = true
                 ORDER BY vss.price_updated_at DESC NULLS LAST
                 LIMIT 1
             ) src ON true
             WHERE pv.product_id = p.id),
            0
        ) AS stock_value
    FROM products p
    WHERE p.is_active = true AND p.deleted_at IS NULL
),
ranked_products AS (
    SELECT
        ROW_NUMBER() OVER (ORDER BY pm.metric_value DESC)::INTEGER AS rank_position,
        pm.product_id,
        pm.sku::VARCHAR,
        pm.name::VARCHAR,
        pm.metric_value::NUMERIC,
        (pm.metric_value / NULLIF(SUM(pm.metric_value) OVER (), 0) * 100)::NUMERIC(10,2) AS percentage,
        (SUM(pm.metric_value) OVER (ORDER BY pm.metric_value DESC) /
         NULLIF(SUM(pm.metric_value) OVER (), 0) * 100)::NUMERIC(10,2) AS cumulative_percentage,
        pm.stock_quantity,
        pm.stock_value::NUMERIC
    FROM product_metrics pm
    WHERE pm.metric_value > 0
)
SELECT
    rp.rank_position,
    rp.product_id,
    rp.sku,
    rp.name,
    rp.metric_value,
    rp.percentage,
    rp.cumulative_percentage,
    CASE
        WHEN rp.cumulative_percentage <= 80 THEN 'A'
        WHEN rp.cumulative_percentage <= 95 THEN 'B'
        ELSE 'C'
    END::CHAR(1) AS abc_class,
    rp.stock_quantity,
    rp.stock_value
FROM ranked_products rp
ORDER BY rp.rank_position
LIMIT p_limit;
$function$;

CREATE OR REPLACE FUNCTION public.get_trending_products(p_limit integer DEFAULT 10, p_days integer DEFAULT 7, p_category_slug character varying DEFAULT NULL::character varying)
 RETURNS TABLE(id uuid, sku character varying, name character varying, slug character varying, primary_image text, min_price numeric, total_views bigint, recent_views bigint, trend_score numeric, stock_available integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH product_prices AS (
  -- Cadeia de preço segura: VSS tier1 → sale_price → suggested_price → 0
  SELECT
    p.id AS product_id,
    COALESCE(
      NULLIF(MIN(vss.cost_price_1), 0),
      NULLIF(p.sale_price, 0),
      NULLIF(p.suggested_price, 0),
      0
    ) AS min_price
  FROM products p
  LEFT JOIN product_variants pv  ON pv.product_id = p.id  AND pv.is_active = true
  LEFT JOIN variant_supplier_sources vss ON vss.variant_id = pv.id AND vss.is_active = true
  WHERE p.is_active = true AND p.deleted_at IS NULL
  GROUP BY p.id, p.sale_price, p.suggested_price
),
product_stock AS (
  SELECT
    pv.product_id,
    COALESCE(SUM(pv.stock_quantity), 0)::integer AS stock_available
  FROM product_variants pv
  GROUP BY pv.product_id
),
product_view_stats AS (
  SELECT
    pviews.product_id::uuid   AS product_id,
    COUNT(*)                  AS total_views,
    COUNT(*) FILTER(
      WHERE pviews.created_at >= NOW() - (p_days || ' days')::interval
    )                         AS recent_views,
    COUNT(*) FILTER(
      WHERE pviews.created_at >= NOW() - (p_days * 2 || ' days')::interval
        AND pviews.created_at <  NOW() - (p_days || ' days')::interval
    )                         AS prev_views
  FROM product_views pviews
  GROUP BY pviews.product_id
)
SELECT
  p.id,
  p.sku::varchar,
  p.name::varchar,
  p.slug::varchar,
  p.primary_image_url AS primary_image,
  COALESCE(pp.min_price, 0)                               AS min_price,
  COALESCE(pvs.total_views, 0)::bigint                    AS total_views,
  COALESCE(pvs.recent_views, 0)::bigint                   AS recent_views,
  -- Trend Score: 1.5× recent + 0.5× previous window
  (COALESCE(pvs.recent_views, 0) * 1.5 +
   COALESCE(pvs.prev_views,   0) * 0.5)::numeric          AS trend_score,
  COALESCE(ps.stock_available, 0)                         AS stock_available
FROM products p
JOIN product_prices pp ON pp.product_id = p.id
LEFT JOIN product_stock ps      ON ps.product_id = p.id
LEFT JOIN product_view_stats pvs ON pvs.product_id = p.id
WHERE
  p.is_active  = true
  AND p.deleted_at IS NULL
  AND (
    p_category_slug IS NULL
    OR EXISTS (
      SELECT 1
      FROM product_category_assignments pca
      JOIN categories c ON c.id = pca.category_id
      WHERE pca.product_id = p.id AND c.slug = p_category_slug
    )
  )
ORDER BY trend_score DESC, recent_views DESC
LIMIT p_limit;
$function$;

DROP FUNCTION IF EXISTS public.fn_fontes_custo_produto(uuid);
