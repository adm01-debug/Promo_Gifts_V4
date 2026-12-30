-- Margem do fornecedor e valor do estoque a custo: so para quem pode ver custo.
--
-- Rollback: supabase/rollbacks/20270103210000_rollback.sql
--
-- Aplicar so com a tela que usa fn_margens_fornecedor ja publicada. Depende de 20270102150000 (leitura por coluna
-- em suppliers), 20270103170000 (fn_pode_ver_custo) e 20270103200000 (fn_margens_fornecedor).
-- Quem edita fornecedor continua gravando a margem; a leitura passa a vir da funcao. Nao muda dado. Reaplicavel.

DO $$
BEGIN
  IF to_regprocedure('public.fn_margens_fornecedor()') IS NULL THEN
    RAISE EXCEPTION 'aplique antes a 20270103200000 (fn_margens_fornecedor)';
  END IF;
  IF has_table_privilege('authenticated', 'public.suppliers', 'SELECT') THEN
    RAISE EXCEPTION 'aplique antes a 20270102150000 (leitura por coluna em suppliers)';
  END IF;
END $$;

-- O gatilho que calcula o preco de venda ao salvar produto le a margem: passa a rodar como dono, senao quem
-- cadastra produto deixaria de conseguir salvar. Ele devolve so o preco.
ALTER FUNCTION public.fn_trigger_calculate_sale_price() SECURITY DEFINER;
ALTER FUNCTION public.fn_trigger_calculate_sale_price() SET search_path TO 'public', 'pg_temp';
REVOKE ALL ON FUNCTION public.fn_trigger_calculate_sale_price() FROM PUBLIC, anon, authenticated;

REVOKE SELECT (default_markup_percent) ON TABLE public.suppliers FROM authenticated;

ALTER POLICY auth_read_markup_configurations ON public.markup_configurations
  USING ((SELECT public.fn_pode_ver_custo()));

CREATE OR REPLACE FUNCTION public.get_inventory_health()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_total_products  INTEGER;
  v_with_stock      INTEGER;
  v_low_stock       INTEGER;
  v_no_stock        INTEGER;
  v_total_value     NUMERIC;
  v_total_units     BIGINT;
  v_ve_custo        BOOLEAN := public.fn_pode_ver_custo();
BEGIN
  SELECT COUNT(*) INTO v_total_products
  FROM products WHERE is_active = true AND deleted_at IS NULL;

  SELECT COUNT(DISTINCT p.id) INTO v_with_stock
  FROM products p
  JOIN product_variants pv ON pv.product_id = p.id
  WHERE p.is_active = true AND p.deleted_at IS NULL
    AND pv.is_active = true          -- FIX: ignora variantes inativas
    AND pv.stock_quantity > 0;

  SELECT COUNT(DISTINCT p.id) INTO v_low_stock
  FROM products p
  JOIN product_variants pv ON pv.product_id = p.id
  WHERE p.is_active = true AND p.deleted_at IS NULL
    AND pv.is_active = true          -- FIX: ignora variantes inativas
    AND pv.stock_quantity > 0 AND pv.stock_quantity < 10;

  v_no_stock := v_total_products - v_with_stock;

  SELECT
    COALESCE(SUM(vss.quantity::bigint * COALESCE(vss.cost_price, 0)), 0),
    COALESCE(SUM(vss.quantity::bigint), 0)
  INTO v_total_value, v_total_units
  FROM product_variants pv
  JOIN products p          ON p.id = pv.product_id
  JOIN variant_supplier_sources vss ON vss.variant_id = pv.id AND vss.is_active = true
  WHERE p.is_active = true AND p.deleted_at IS NULL AND pv.is_active = true;

  RETURN json_build_object(
    'summary', json_build_object(
      'total_products',    v_total_products,
      'with_stock',        v_with_stock,
      'with_stock_pct',    ROUND((v_with_stock::NUMERIC / NULLIF(v_total_products,0) * 100), 1),
      'low_stock',         v_low_stock,
      'no_stock',          v_no_stock,
      'no_stock_pct',      ROUND((v_no_stock::NUMERIC / NULLIF(v_total_products,0) * 100), 1)
    ),
    'inventory', json_build_object(
      'total_units',  v_total_units,
      'total_value',  CASE WHEN v_ve_custo THEN ROUND(v_total_value, 2) END,
      'currency',     'BRL',
      'note',         CASE WHEN v_ve_custo THEN 'Valor calculado via VSS cost_price (custo líquido fornecedor)' END
    ),
    'alerts', json_build_object(
      'critical_low_stock', v_low_stock,
      'out_of_stock',       v_no_stock
    ),
    'generated_at', NOW()
  );
END;
$function$;

DO $$
BEGIN
  IF has_column_privilege('authenticated', 'public.suppliers', 'default_markup_percent', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.suppliers', 'default_markup_percent', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.suppliers', 'name', 'SELECT') THEN
    RAISE EXCEPTION 'pos-check: privilegios de suppliers fora do esperado';
  END IF;
END $$;
