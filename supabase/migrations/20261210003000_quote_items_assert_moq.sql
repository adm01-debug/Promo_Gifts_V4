-- Rollback: supabase/rollbacks/20261210003000_rollback.sql
--
-- PENDENTE-CODIGO medio de docs/pendencias/_p1-revalidado-2026-12-02.md: nada
-- no banco impedia orcar abaixo da quantidade minima de venda do produto. O
-- caminho normal (fora de kit) grava direto em quote_items sem revalidacao no
-- servidor: src/services/quoteService.ts:398
-- supabase.from('quote_items').insert(itemsPayload).
--
-- Evidencia medida contra o snapshot vivo (docs/contexto/supabase/):
--   * triggers de quote_items = set_updated_at_trigger,
--     trg_prevent_non_admin_quote_item_price_change,
--     trg_quote_items_calc_subtotal, trg_quote_items_discount_integrity_deferred,
--     trg_quote_items_parent_immutable, trg_quotes_recalc_from_items,
--     trg_validate_selected_packaging -- nenhum de MOQ.
--   * public.products.min_quantity ("quantidade minima de venda", default 1) e
--     mantida por trg_set_min_quantity/fn_trigger_set_min_quantity a partir de
--     min_order_quantity (override por produto) + categories.min_order_quantity
--     (propagacao por categoria).
--   * public.vw_products_min_quantity.effective_min_quantity
--     (= COALESCE(product_override, category_min, 1), security_invoker=true) e
--     a MESMA fonte que create_kit_quote_transactional ja usa para validar MOQ
--     no caminho de kit (linha "Pedido minimo: mesma fonte que o cliente" no
--     corpo da funcao) -- usar a view aqui, nao products.min_quantity direto,
--     para as duas validacoes nunca divergirem.
--   * quote_items.kit_group_id marca linha originada de kit. Nessas linhas,
--     quantity e a quantidade do COMPONENTE por kit (ceil(quantidade_da_linha
--     / kit_count), tipicamente pequena), nao a quantidade total do pedido --
--     create_kit_quote_transactional ja valida a quantidade TOTAL da linha
--     contra effective_min_quantity antes de chegar aqui. Um gatilho cego em
--     quote_items.quantity bloquearia componente de kit legitimo comparando o
--     numero errado. Por isso o gatilho abaixo PULA quando kit_group_id IS NOT
--     NULL.
--   * authenticated tem SELECT em vw_products_min_quantity, products e
--     categories (grants.md) -- a view roda como quem chama (security_invoker),
--     sem precisar de SECURITY DEFINER aqui.
--
-- Escopo deliberadamente conservador (so BEFORE INSERT, nao UPDATE): sem
-- acesso a um banco vivo nesta sessao para contar quantas linhas historicas já
-- ficariam abaixo do minimo atual, um gatilho em UPDATE arriscaria travar a
-- edicao de orcamentos antigos por um motivo alheio ao que o vendedor está
-- editando. INSERT-only fecha o buraco real (linha nova sem nenhuma
-- validacao) sem tocar comportamento de dado existente.

CREATE OR REPLACE FUNCTION public.fn_quote_items_assert_moq()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_min_qty integer;
BEGIN
  -- Componente de kit: já validado na quantidade total da linha por
  -- create_kit_quote_transactional, com a mesma fonte (vw_products_min_quantity).
  IF NEW.kit_group_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Item manual/sem produto de catálogo: nada a validar.
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT v.effective_min_quantity INTO v_min_qty
  FROM public.vw_products_min_quantity v
  WHERE v.id = NEW.product_id;

  IF COALESCE(v_min_qty, 1) > 1 AND NEW.quantity < v_min_qty THEN
    RAISE EXCEPTION
      'Quantidade % abaixo da quantidade mínima de venda (%) para este produto.',
      NEW.quantity, v_min_qty
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quote_items_assert_moq ON public.quote_items;

CREATE TRIGGER trg_quote_items_assert_moq
  BEFORE INSERT ON public.quote_items
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_quote_items_assert_moq();
