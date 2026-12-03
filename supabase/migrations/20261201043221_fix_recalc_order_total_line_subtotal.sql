-- Migration: 20261201043221_fix_recalc_order_total_line_subtotal
-- O total do pedido (orders.subtotal / orders.total) passa a somar o
-- subtotal de cada linha (order_items.subtotal), em vez de recalcular com
-- outra fórmula.
--
-- Causa: o trigger AFTER order_items_recalc_total -> recalc_order_total()
-- (migration 20260522143654) soma
--   ROUND(quantity * (unit_price - discount_amount + personalization_cost), 2)
-- ou seja, trata personalization_cost e discount_amount como valor POR
-- UNIDADE. No resto do domínio esses dois campos são valor da LINHA:
--   - fn_order_items_calc_subtotal (BEFORE): quantity*unit_price + personalization_cost - discount_amount
--   - CHECK order_items_subtotal_match (20261130020002): mesma fórmula
--   - quote_items / fn_quotes_recalc_subtotal_from_items: mesma fórmula
--   - front src/services/orderService.ts:83: soma item.subtotal
-- Para quantity=1 as duas fórmulas coincidem; para quantity>1 com
-- personalização o pedido sai INFLADO (e com desconto, reduzido demais).
-- convert_quote_to_order copia personalization_cost/discount_amount dos
-- quote_items sem converter: em 2026-12-01, 3 itens de orçamento reais com
-- quantity>1 e personalização/desconto dariam pedidos com diferença somada
-- de R$ 908.243,52 entre as duas fórmulas. Achado da revalidação do P0 #57
-- da auditoria de 2026-11-28.
--
-- Verificado ao vivo: os 5 pedidos existentes têm orders.subtotal igual à
-- soma de order_items.subtotal (nenhum tem o caso acima) -- nenhum dado
-- precisa de recálculo.
--
-- Fix: mesma função, mesmo trigger, mesmos efeitos em orders (subtotal,
-- total = subtotal - desconto do pedido + frete + impostos, updated_at);
-- só troca a soma por SUM(oi.subtotal).
--
-- Rollback: supabase/rollbacks/20261201043221_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT prosrc LIKE '%SUM(oi.subtotal)%' FROM pg_proc WHERE proname = 'recalc_order_total';  -- true
--   SELECT count(*) FROM orders o WHERE o.subtotal <> COALESCE((SELECT SUM(subtotal) FROM order_items WHERE order_id = o.id), 0);  -- 0

CREATE OR REPLACE FUNCTION public.recalc_order_total()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_order_id uuid;
  v_items_subtotal numeric;
BEGIN
  v_order_id := COALESCE(NEW.order_id, OLD.order_id);

  -- order_items.subtotal já é o valor da linha (fn_order_items_calc_subtotal + CHECK).
  SELECT COALESCE(SUM(oi.subtotal), 0)
    INTO v_items_subtotal
    FROM public.order_items oi
   WHERE oi.order_id = v_order_id;

  UPDATE public.orders o
  SET subtotal = v_items_subtotal,
      total = ROUND(
        v_items_subtotal
        - COALESCE(o.discount_amount,0)
        + COALESCE(o.shipping_cost,0)
        + COALESCE(o.tax_amount,0)
      ,2),
      updated_at = now()
  WHERE o.id = v_order_id;

  RETURN COALESCE(NEW, OLD);
END$function$;
