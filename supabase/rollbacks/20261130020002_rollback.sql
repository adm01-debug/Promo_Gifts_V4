-- Rollback de 20261130020002_fix_order_items_subtotal_check
-- Restaura o CHECK anterior (multiplicava personalization_cost e
-- discount_amount por quantity). NAO usar em condições normais --
-- reintroduz o 23514 em pedidos com quantity>1 e personalização/desconto.

ALTER TABLE public.order_items
  DROP CONSTRAINT order_items_subtotal_match;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_subtotal_match
  CHECK (subtotal = round(((quantity)::numeric * ((unit_price - COALESCE(discount_amount, (0)::numeric)) + COALESCE(personalization_cost, (0)::numeric))), 2));
