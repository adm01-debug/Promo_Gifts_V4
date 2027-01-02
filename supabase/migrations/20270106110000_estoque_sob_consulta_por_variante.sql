-- Migration: 20270106110000_estoque_sob_consulta_por_variante (E571)
-- Rollback: supabase/rollbacks/20270106110000_rollback.sql
--
-- CAUSA: o XBZ marca o item como CONSULTE (quantidade desconhecida) em raw_data->>'Disponivel' do Bronze. A marca
-- não chega ao Ouro: a tela do produto recebe só o número (em geral 0) e trata o item como sem estoque.
--
-- O QUE FAZ: cria uma função SÓ DE LEITURA que devolve, das variantes pedidas, as que estão em CONSULTE na última
-- linha do fornecedor XBZ. Devolve apenas o id da variante (nenhum campo do Bronze sai). Não grava nada, não
-- altera tabela, coluna, gatilho nem cron. Índice usado: idx_fk_supplier_products_raw_variant_id (já existe).

CREATE OR REPLACE FUNCTION public.fn_variant_stock_consult(p_variant_ids uuid[])
RETURNS TABLE (variant_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT ultima.variant_id
    FROM (
      SELECT DISTINCT ON (r.variant_id)
             r.variant_id,
             upper(btrim(r.raw_data->>'Disponivel')) AS disponivel
        FROM public.supplier_products_raw r
        JOIN public.suppliers s ON s.id = r.supplier_id AND s.code = 'XBZ'
       WHERE r.variant_id = ANY (p_variant_ids)
         AND (auth.uid() IS NOT NULL OR auth.role() = 'service_role')
       ORDER BY r.variant_id, r.updated_at DESC, r.id
    ) ultima
   WHERE ultima.disponivel = 'CONSULTE';
$$;

COMMENT ON FUNCTION public.fn_variant_stock_consult(uuid[]) IS
  'Variantes em CONSULTE no XBZ (quantidade desconhecida, não zero). Só leitura; devolve apenas variant_id. SECURITY DEFINER; EXECUTE restrito a authenticated e service_role.';

REVOKE ALL ON FUNCTION public.fn_variant_stock_consult(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_variant_stock_consult(uuid[]) TO authenticated, service_role;
