-- Migration: 20261206040000_fix_get_abc_curve_price_source
-- Rollback: supabase/rollbacks/20261206040000_rollback.sql
--
-- Causa (medida em producao, 2026-12-06):
--   `public.get_abc_curve()` referencia `product_variants.price_1` em dois
--   pontos (metrica `stock_value` e a coluna `stock_value` do retorno). Essa
--   coluna NAO existe: `product_variants` nao tem nenhuma coluna de preco.
--   Como a coluna `stock_value` e computada no CTE `product_metrics` para
--   TODAS as metricas, a funcao falha em QUALQUER chamada, nao apenas em
--   `stock_value`. Evidencia:
--
--     SELECT count(*) FROM get_abc_curve('revenue', 5);
--     ERROR: 42703: column pv.price_1 does not exist
--     CONTEXT: SQL function "get_abc_curve" during startup
--
--   Resultado: a curva ABC (classificacao A/B/C do catalogo por faturamento,
--   volume ou valor imobilizado) nunca funcionou em producao.
--
-- Correcao:
--   O preco de custo vive em `variant_supplier_sources.cost_price` — mesma
--   fonte que `get_inventory_health()` ja usa para o valor imobilizado. A
--   expressao passa a ler o custo da fonte ATIVA mais recente de cada
--   variante, via LEFT JOIN LATERAL com LIMIT 1, para nao multiplicar a
--   quantidade por variante quando ha mais de uma fonte ativa.
--   Nada mais da funcao muda: assinatura, retorno, metricas `revenue` e
--   `quantity`, ranking, percentuais e classificacao A/B/C ficam iguais.
--
-- Conferencia do numero novo (producao, leitura, 2026-12-06):
--   6.289 produtos ativos com valor imobilizado > 0; total R$ 751.529.187,08
--   (108.587.500 unidades) — bate com a soma por `variant_supplier_sources`
--   (R$ 751.529.187,08 / 108.580.444 un), ou seja `pv.stock_quantity` esta
--   sincronizado com a fonte.

CREATE OR REPLACE FUNCTION public.get_abc_curve(
  p_metric character varying DEFAULT 'revenue'::character varying,
  p_limit integer DEFAULT 100
)
RETURNS TABLE(
  rank_position integer,
  product_id uuid,
  sku character varying,
  name character varying,
  metric_value numeric,
  percentage numeric,
  cumulative_percentage numeric,
  abc_class character,
  stock_quantity integer,
  stock_value numeric
)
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

COMMENT ON FUNCTION public.get_abc_curve(character varying, integer) IS
  'Curva ABC do catalogo por faturamento, volume vendido ou valor imobilizado. O custo vem de variant_supplier_sources.cost_price (fonte ativa mais recente da variante) — product_variants nao tem coluna de preco.';
