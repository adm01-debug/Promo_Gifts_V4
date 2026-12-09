-- Migration: 20261207012000_fecha_custo_fornecedor_para_vendedor
-- Rollback: supabase/rollbacks/20261207012000_rollback.sql
--
-- Fecha o preco de custo de fornecedor para qualquer usuario logado e devolve o
-- mesmo dado a supervisor+ por um caminho com checagem de papel.
--
-- Estado medido em 2026-12-07 no projeto canonico (pg_catalog, read-only):
--   public.stock_daily_summary  relacl {authenticated=rxtm/postgres} -> SELECT de tabela
--     RLS on, policy auth_read_stock_daily_summary | SELECT | qual=true | {authenticated}
--     3.566.511 linhas, 3.502.380 com cost_price_open/close preenchido
--   public.stock_snapshots      relacl {authenticated=rxtm/postgres} -> SELECT de tabela
--     RLS on, policy auth_read_stock_snapshots | SELECT | qual=true | {authenticated}
--     175.518 linhas, 1.355 com cost_price_old/new/delta preenchido
--   anon: relacl {anon=xtm/postgres} nos dois casos -> NAO tem SELECT, nada a revogar.
--
-- O vazamento nao era so de API: src/pages/products/ProductDetail.tsx:416 monta
-- StockHistoryChart em /produto/:id (rota ProtectedRoute, qualquer autenticado) e
-- src/components/products/StockHistoryChart.tsx:432 oferece o botao "Ver custo",
-- que renderiza a media ponderada de cost_price_close.
--
-- Por que GRANT por coluna e nao ALTER POLICY: a policy com qual=true tambem
-- sustenta o sparkline do catalogo (src/hooks/intelligence/useSparklineSales.tsx:131),
-- que le as mesmas tabelas sem custo. Apertar a policy zeraria o sparkline.
-- Por que REVOKE de tabela antes do GRANT de coluna: no Postgres o privilegio de
-- tabela nao e subtraido por REVOKE de coluna -- um "REVOKE SELECT (coluna)" aqui
-- seria no-op.
--
-- Sem BEGIN/COMMIT proprios: o db-apply-migration.yml aplica com psql -1 (uma
-- transacao unica); o post-check abaixo aborta e reverte tudo se falhar.

-- 1. stock_daily_summary: SELECT deixa de ser de tabela e passa a ser das 20
--    colunas sem custo (ficam fora: cost_price_open, cost_price_close, price_changed).
REVOKE SELECT ON TABLE public.stock_daily_summary FROM authenticated;
GRANT SELECT (
  id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id,
  product_id, summary_date, stock_open, stock_close, stock_min, stock_max,
  net_change, units_depleted, units_restocked, restock_detected, restock_quantity,
  restock_count, sync_count, created_at, restock_zero_to_positive
) ON TABLE public.stock_daily_summary TO authenticated;

-- 2. stock_snapshots: idem, 17 colunas sem custo
--    (ficam fora: cost_price_old, cost_price_new, cost_price_delta).
REVOKE SELECT ON TABLE public.stock_snapshots FROM authenticated;
GRANT SELECT (
  id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id,
  product_id, stock_main_old, stock_main_new, stock_main_delta,
  stock_other_old, stock_other_new, stock_other_delta,
  stock_total_old, stock_total_new, change_type, captured_at, sync_source
) ON TABLE public.stock_snapshots TO authenticated;

-- 3. Caminho com papel para supervisor+ (dev, supervisor, admin, manager).
--    Mesmo padrao de fn_get_rupture_alerts: SECURITY DEFINER, search_path fixo e
--    o guard dentro do corpo, para que a funcao devolva zero linha em vez de erro.
--    Devolve a serie ja agregada por data (media ponderada por stock_close), que e
--    exatamente o que o grafico calculava no cliente -- o cliente deixa de receber
--    custo linha a linha.
CREATE OR REPLACE FUNCTION public.fn_stock_cost_history(
  p_product_id uuid,
  p_days integer DEFAULT 90,
  p_supplier_id uuid DEFAULT NULL
)
RETURNS TABLE(
  summary_date date,
  custo_medio_ponderado numeric,
  estoque_total bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    s.summary_date,
    round(
      sum(s.cost_price_close * s.stock_close)::numeric
        / nullif(sum(s.stock_close), 0),
      4
    ) AS custo_medio_ponderado,
    sum(s.stock_close)::bigint AS estoque_total
  FROM public.stock_daily_summary s
  WHERE public.is_supervisor_or_above((SELECT auth.uid()))
    AND s.product_id = p_product_id
    AND s.summary_date >= (current_date - LEAST(GREATEST(p_days, 1), 365))
    AND s.cost_price_close IS NOT NULL
    AND s.stock_close > 0
    AND (p_supplier_id IS NULL OR s.supplier_id = p_supplier_id)
  GROUP BY s.summary_date
  ORDER BY s.summary_date;
$function$;

ALTER FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) TO service_role;

COMMENT ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) IS
  'Serie diaria de custo medio ponderado de compra por produto. Exige supervisor+ '
  '(is_supervisor_or_above); para os outros papeis devolve zero linha. Criada em '
  '2026-12-07 junto com o REVOKE de SELECT de cost_price_* em stock_daily_summary '
  'e stock_snapshots.';

-- 4. Post-check: aborta a propria migration se o resultado nao for o esperado.
DO $$
DECLARE
  v_tem_select_tabela boolean;
  v_tem_coluna_custo  boolean;
  v_cols_liberadas    integer;
BEGIN
  -- 4.1 authenticated nao pode mais ter SELECT de tabela
  SELECT has_table_privilege('authenticated', 'public.stock_daily_summary', 'SELECT')
    INTO v_tem_select_tabela;
  IF v_tem_select_tabela THEN
    RAISE EXCEPTION 'stock_daily_summary ainda concede SELECT de tabela a authenticated';
  END IF;

  SELECT has_table_privilege('authenticated', 'public.stock_snapshots', 'SELECT')
    INTO v_tem_select_tabela;
  IF v_tem_select_tabela THEN
    RAISE EXCEPTION 'stock_snapshots ainda concede SELECT de tabela a authenticated';
  END IF;

  -- 4.2 nenhuma coluna de custo pode estar legivel
  SELECT bool_or(x) INTO v_tem_coluna_custo FROM (
    SELECT has_column_privilege('authenticated', 'public.stock_daily_summary', c, 'SELECT') AS x
      FROM unnest(ARRAY['cost_price_open', 'cost_price_close', 'price_changed']) c
    UNION ALL
    SELECT has_column_privilege('authenticated', 'public.stock_snapshots', c, 'SELECT')
      FROM unnest(ARRAY['cost_price_old', 'cost_price_new', 'cost_price_delta']) c
  ) t;
  IF v_tem_coluna_custo THEN
    RAISE EXCEPTION 'alguma coluna de custo continua legivel para authenticated';
  END IF;

  -- 4.3 as colunas de negocio precisam continuar legiveis (senao o grafico e o
  --     sparkline do catalogo quebram)
  SELECT count(*) INTO v_cols_liberadas FROM (
    SELECT c FROM unnest(ARRAY[
      'id', 'variant_supplier_source_id', 'supplier_id', 'variant_id', 'product_id',
      'summary_date', 'stock_open', 'stock_close', 'stock_min', 'stock_max',
      'net_change', 'units_depleted', 'units_restocked', 'restock_detected'
    ]) c
  ) t WHERE has_column_privilege('authenticated', 'public.stock_daily_summary', t.c, 'SELECT');
  IF v_cols_liberadas <> 14 THEN
    RAISE EXCEPTION 'stock_daily_summary: esperava 14 colunas de negocio legiveis, achei %', v_cols_liberadas;
  END IF;

  -- 4.4 a RPC precisa existir com o guard e sem acesso de anon
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'fn_stock_cost_history'
       AND p.prosecdef
       AND array_to_string(p.proconfig, ',') LIKE '%search_path=public%pg_temp%'
       AND p.prosrc LIKE '%is_supervisor_or_above%'
  ) THEN
    RAISE EXCEPTION 'fn_stock_cost_history nao ficou SECURITY DEFINER com search_path fixo e guard de papel';
  END IF;

  IF has_function_privilege('anon', 'public.fn_stock_cost_history(uuid, integer, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'fn_stock_cost_history ficou executavel por anon';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.fn_stock_cost_history(uuid, integer, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'fn_stock_cost_history nao ficou executavel por authenticated';
  END IF;
END
$$;
