-- Fecha o custo de fornecedor em variant_supplier_sources para o usuário logado comum.
--
-- Rollback: supabase/rollbacks/20270102110000_rollback.sql
--
-- Estado lido no contexto gerado do banco em 2026-12-25 (commit 74e302f8 da branch contexto):
-- `authenticated` tem SELECT de tabela inteira e a policy variant_stocks_select_org libera a
-- linha a qualquer membro da organização. Um vendedor lê cost_price, cost_price_1..5,
-- list_price, your_price e raw_data pela API, mesmo sem nenhuma tela mostrar.
-- Decisão do dono (16/12/2026): custo não vai a usuário logado comum; o acesso é por coluna.
--
-- SELECT de tabela não é subtraído por REVOKE de coluna: por isso revoga a tabela e concede
-- as 59 colunas sem custo. INSERT/UPDATE/DELETE seguem iguais. v_variant_sale_prices_public
-- (preço por quantidade do vendedor) roda como owner e não muda.
--
-- ORDEM: aplicar só com a PR #5919 em produção. Antes dela a tela do vendedor lê o custo.
--
-- products.cost_price é fechado pela 20270102120000.

-- 1. Custo por fonte para a ficha do produto (supervisor+). Outros papéis: zero linha.
CREATE OR REPLACE FUNCTION public.fn_fontes_custo_produto(p_product_id uuid)
 RETURNS TABLE(
   variant_id uuid, supplier_id uuid, supplier_sku text, cost_price numeric, your_price numeric,
   list_price numeric, lead_time_days integer, min_order_qty integer, is_preferred boolean,
   is_active boolean, stock_main_warehouse integer, stock_other_warehouses integer
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT v.variant_id, v.supplier_id, v.supplier_sku::text, v.cost_price, v.your_price,
         v.list_price, v.lead_time_days, v.min_order_qty, v.is_preferred,
         v.is_active, v.stock_main_warehouse, v.stock_other_warehouses
  FROM public.product_variants pv
  JOIN public.variant_supplier_sources v ON v.variant_id = pv.id
  WHERE (SELECT public.is_supervisor_or_above((SELECT auth.uid())))
    AND pv.product_id = p_product_id
    AND pv.is_active;
$function$;

REVOKE ALL ON FUNCTION public.fn_fontes_custo_produto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_fontes_custo_produto(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_fontes_custo_produto(uuid) IS
  'Fontes de fornecimento de um produto com custo. Exige supervisor+; outros papeis recebem zero linha.';

-- 2. Trigger que lê custo a cada INSERT/UPDATE da tabela: passa a rodar como owner, senão o
--    admin deixa de salvar dado fiscal (permission denied dentro do trigger).
ALTER FUNCTION public.fn_trigger_supplier_source_price() SECURITY DEFINER;
ALTER FUNCTION public.fn_trigger_supplier_source_price() SET search_path TO 'public', 'pg_temp';
REVOKE ALL ON FUNCTION public.fn_trigger_supplier_source_price() FROM PUBLIC, anon, authenticated;
--    fn_calculate_sale_price é chamada também pelo trigger de INSERT de product_variants: sem isto
--    criar variante falharia. Devolve só o preço de venda.
ALTER FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) SECURITY DEFINER;
ALTER FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) SET search_path TO 'public', 'pg_temp';
REVOKE ALL ON FUNCTION public.fn_calculate_sale_price(uuid, integer, uuid) FROM PUBLIC, anon;

-- 3. Curva ABC: soma estoque x custo. Vira DEFINER com a trava de admin dentro (a tela já é
--    AdminRoute; antes a função não tinha trava nenhuma).
CREATE OR REPLACE FUNCTION public.get_abc_curve(p_metric character varying DEFAULT 'revenue'::character varying, p_limit integer DEFAULT 100)
 RETURNS TABLE(rank_position integer, product_id uuid, sku character varying, name character varying, metric_value numeric, percentage numeric, cumulative_percentage numeric, abc_class character, stock_quantity integer, stock_value numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
      AND ((SELECT public.is_admin_or_above((SELECT auth.uid()))) OR (SELECT auth.role()) = 'service_role')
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

-- 4. Produtos em alta: devolvia o menor custo de fornecedor como "min_price".
CREATE OR REPLACE FUNCTION public.get_trending_products(p_limit integer DEFAULT 10, p_days integer DEFAULT 7, p_category_slug character varying DEFAULT NULL::character varying)
 RETURNS TABLE(id uuid, sku character varying, name character varying, slug character varying, primary_image text, min_price numeric, total_views bigint, recent_views bigint, trend_score numeric, stock_available integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH product_prices AS (
  -- Só preço de venda: o custo de fornecedor não entra aqui (decisão do dono, 16/12/2026).
  SELECT
    p.id AS product_id,
    COALESCE(NULLIF(p.sale_price, 0), NULLIF(p.suggested_price, 0), 0) AS min_price
  FROM products p
  WHERE p.is_active = true AND p.deleted_at IS NULL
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

-- 5. Privilégio por coluna.
REVOKE SELECT ON TABLE public.variant_supplier_sources FROM authenticated;
GRANT SELECT (
  id, organization_id, variant_id, supplier_id, quantity, source, last_synced_at, sync_status,
  sync_error, updated_at, next_quantity_1, next_date_1, next_quantity_2, next_date_2,
  next_quantity_3, next_date_3, supplier_sku, supplier_color_code, supplier_color_name,
  min_qty_1, min_qty_2, min_qty_3, min_qty_4, min_qty_5, lead_time_days, min_order_qty,
  pack_quantity, sale_multiplier, is_preferred, priority, is_active, supplier_images,
  supplier_videos, supplier_thumbnail, removed_from_api, removed_at, stock_main_warehouse,
  stock_other_warehouses, supplier_availability_status, supplier_ipi_rate, supplier_branch_id,
  icms_rate, pis_rate, cofins_rate, cfop, csosn, cest, cst, operation_nature, price_updated_at,
  next_quantity_4, next_quantity_5, next_quantity_6, next_date_4, next_date_5, next_date_6,
  stock_synced_at, stock_reliability, supplier_product_id
) ON TABLE public.variant_supplier_sources TO authenticated;

-- 6. vw_variant_sale_prices mostra custo e markup: sai do alcance de `authenticated`. Passa a
--    rodar como owner só para continuar alimentando v_compras_precos_variante, que já filtra
--    por admin; view INVOKER dentro de view DEFINER confere o privilégio de quem consulta.
REVOKE ALL ON TABLE public.vw_variant_sale_prices FROM PUBLIC, anon, authenticated;
ALTER VIEW public.vw_variant_sale_prices SET (security_invoker = false);

-- 7. Confere e aborta tudo se o resultado não for o esperado.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['cost_price', 'list_price', 'your_price', 'raw_data', 'cost_price_1', 'cost_price_2', 'cost_price_3', 'cost_price_4', 'cost_price_5']) c
    WHERE has_column_privilege('authenticated', 'public.variant_supplier_sources', c, 'SELECT')
       OR has_column_privilege('anon', 'public.variant_supplier_sources', c, 'SELECT')
  ) THEN
    RAISE EXCEPTION 'custo de fornecedor continua legivel em variant_supplier_sources';
  END IF;
  IF NOT has_column_privilege('authenticated', 'public.variant_supplier_sources', 'quantity', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.variant_supplier_sources', 'next_date_1', 'SELECT') THEN
    RAISE EXCEPTION 'colunas de estoque ficaram sem leitura';
  END IF;
  IF has_table_privilege('authenticated', 'public.vw_variant_sale_prices', 'SELECT') THEN
    RAISE EXCEPTION 'vw_variant_sale_prices continua legivel para authenticated';
  END IF;
  IF has_function_privilege('anon', 'public.fn_fontes_custo_produto(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon executa funcao de custo';
  END IF;
END $$;
