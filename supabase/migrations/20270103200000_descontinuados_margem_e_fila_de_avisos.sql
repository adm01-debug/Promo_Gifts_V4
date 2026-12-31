-- Tres leituras do servidor passam a seguir a regra de quem pode ver o que.
--
-- Rollback: supabase/rollbacks/20270103200000_rollback.sql
--
-- 1. Lista de descontinuados: a coluna de custo vem vazia para quem nao e supervisor ou acima. O resto da lista
--    continua igual para todos; a tela ja mostra traco quando a coluna vem vazia.
-- 2. fn_margens_fornecedor: leitura da margem padrao do fornecedor para quem pode ver custo. E nova; a tela de
--    fornecedores passa a usa-la antes de a coluna ser restrita (20270103210000).
-- 3. Fila de avisos: so o servidor retira avisos da fila e confirma a entrega. Nenhuma tela chama as funcoes.
-- Depende de fn_pode_ver_custo (20270103170000). Nao muda dado. Reaplicavel.

DO $$
BEGIN
  IF to_regprocedure('public.fn_pode_ver_custo()') IS NULL THEN
    RAISE EXCEPTION 'aplique antes a 20270103170000 (fn_pode_ver_custo)';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_get_discontinued_products(p_supplier_code text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_status text DEFAULT 'stock_zero'::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows    jsonb;
  v_total   int;
  v_limit   int  := GREATEST(0, LEAST(COALESCE(p_limit, 50), 500));
  v_offset  int  := GREATEST(0, COALESCE(p_offset, 0));
  v_status  text := COALESCE(p_status, 'stock_zero');
  v_ve_custo  boolean := public.fn_pode_ver_custo();
  v_suppliers uuid[] := ARRAY[
    'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'::uuid,
    'd6718a29-e954-4c1b-bd84-03ea24884900'::uuid,
    'd2734e23-d633-4819-bb15-e51aa44e2118'::uuid,
    '841cd690-210a-422a-908c-7676828db272'::uuid
  ];
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM products p JOIN suppliers s ON s.id = p.supplier_id
  WHERE p.supplier_id = ANY(v_suppliers)
    AND p.is_active = true
    AND (v_status = 'has_request' OR p.stock_quantity = 0)
    AND (p_supplier_code IS NULL OR s.code = p_supplier_code)
    AND (p_search IS NULL OR
         p.name ILIKE '%' || p_search || '%' OR
         p.supplier_reference ILIKE '%' || p_search || '%')
    AND (v_status NOT IN ('has_request') OR EXISTS (
      SELECT 1 FROM product_deactivation_requests pdr
      WHERE pdr.product_id = p.id AND pdr.status = 'pending'
    ));

  SELECT jsonb_agg(row)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id',                 p.id,
      'supplier_code',      s.code,
      'supplier_name',      s.name,
      'supplier_reference', p.supplier_reference,
      'name',               p.name,
      'sku',                p.sku,
      'stock_quantity',     p.stock_quantity,
      'is_stockout',        p.is_stockout,
      'is_active',          p.is_active,
      'sale_price',         p.sale_price,
      'cost_price',         CASE WHEN v_ve_custo THEN p.cost_price END,
      'primary_image_url',  p.primary_image_url,
      'last_sync_at',       p.last_sync_at,
      'updated_at',         p.updated_at,
      'stock_zero_since',   p.updated_at,
      'deactivation_request', (
        SELECT jsonb_build_object(
          'id',           pdr.id,
          'status',       pdr.status,
          'reason',       pdr.reason,
          'reason_code',  pdr.reason_code,
          'requested_by', pdr.requested_by_name,
          'requested_at', pdr.requested_at,
          'approved_by',  pdr.approved_by_name,
          'approved_at',  pdr.approved_at
        )
        FROM product_deactivation_requests pdr
        WHERE pdr.product_id = p.id ORDER BY pdr.requested_at DESC LIMIT 1
      ),
      'variants_ativas',     (SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=true),
      'variants_com_estoque',(SELECT COUNT(*) FROM product_variants pv WHERE pv.product_id=p.id AND pv.is_active=true AND pv.stock_quantity>0)
    ) AS row
    FROM products p JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.supplier_id = ANY(v_suppliers)
      AND p.is_active = true
      AND (v_status = 'has_request' OR p.stock_quantity = 0)
      AND (p_supplier_code IS NULL OR s.code = p_supplier_code)
      AND (p_search IS NULL OR
           p.name ILIKE '%' || p_search || '%' OR
           p.supplier_reference ILIKE '%' || p_search || '%')
      AND (v_status NOT IN ('has_request') OR EXISTS (
        SELECT 1 FROM product_deactivation_requests pdr
        WHERE pdr.product_id = p.id AND pdr.status = 'pending'
      ))
    ORDER BY p.updated_at DESC, p.id   -- ← TIE-BREAKER ADICIONADO
    LIMIT v_limit OFFSET v_offset
  ) sub;

  RETURN jsonb_build_object(
    'total',   v_total,
    'limit',   v_limit,
    'offset',  v_offset,
    'items',   COALESCE(v_rows, '[]')
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_margens_fornecedor()
 RETURNS TABLE(supplier_id uuid, default_markup_percent numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  SELECT s.id, s.default_markup_percent
  FROM public.suppliers s
  WHERE (SELECT public.fn_pode_ver_custo());
$function$;
REVOKE ALL ON FUNCTION public.fn_margens_fornecedor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_margens_fornecedor() TO authenticated, service_role;
COMMENT ON FUNCTION public.fn_margens_fornecedor() IS
  'Margem padrao por fornecedor. Supervisor ou acima e servidor; outros papeis recebem zero linha.';

REVOKE ALL ON FUNCTION public.process_notifications_queue(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_notifications_queue(integer) TO service_role;
REVOKE ALL ON FUNCTION public.confirm_notifications_dispatched(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_notifications_dispatched(uuid[]) TO service_role;

DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.process_notifications_queue(integer)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.confirm_notifications_dispatched(uuid[])', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_margens_fornecedor()', 'EXECUTE') THEN
    RAISE EXCEPTION 'pos-check: permissao de execucao fora do esperado';
  END IF;
END $$;
