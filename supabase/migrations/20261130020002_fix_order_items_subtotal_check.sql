-- Migration: 20261130020002_fix_order_items_subtotal_check
-- Corrige o CHECK de order_items.subtotal para bater com a fórmula do
-- trigger que de fato calcula o valor, fechando um 23514 real na
-- conversão de orçamento em pedido.
--
-- Causa: o trigger BEFORE INSERT/UPDATE fn_order_items_calc_subtotal
-- calcula
--   subtotal = quantity * unit_price + personalization_cost - discount_amount
-- (personalization_cost e discount_amount são valores FLAT da linha, não
-- multiplicados por quantity -- mesma convenção de fn_quotes_recalc_subtotal_from_items
-- e do comentário em create_quote_transactional: "personalization_cost já
-- é o total da personalização da linha").
--
-- O CHECK order_items_subtotal_match, porém, exige
--   subtotal = round(quantity * (unit_price - discount_amount + personalization_cost), 2)
-- que multiplica personalization_cost e discount_amount por quantity.
--
-- Para quantity=1 as duas fórmulas coincidem (multiplicar por 1 é
-- identidade) -- por isso o defeito não aparece em pedidos de 1 unidade.
-- Para quantity>1 com personalização ou desconto, o valor que o próprio
-- trigger grava em NEW.subtotal viola o CHECK, e o INSERT feito por
-- convert_quote_to_order (que copia quote_items.subtotal, recalculado
-- pelo trigger na mesma fórmula flat) falha com SQLSTATE 23514. Achado P0
-- #57 da auditoria de 2026-11-28.
--
-- Verificado ao vivo nesta sessão: 9 linhas em order_items hoje, 0
-- violariam o CHECK corrigido (SELECT count(*) FILTER (WHERE subtotal <>
-- round(quantity*unit_price + personalization_cost - discount_amount, 2))
-- FROM order_items) -- tabela pequena, sem risco de validação.
--
-- Fix: corrige o CHECK para a mesma fórmula do trigger (que é a
-- convenção usada em todo o domínio de quotes/order_items). Não altera o
-- trigger, nem convert_quote_to_order, nem nenhum dado existente.
--
-- Rollback: supabase/rollbacks/20261130020002_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pos-apply:
--   INSERT INTO order_items (order_id, product_name, quantity, unit_price, personalization_cost, discount_amount)
--   VALUES (<order existente>, 'teste', 2, 10, 5, 1);
--   -- antes: falhava com 23514. depois: subtotal = 2*10 + 5 - 1 = 24, passa.

ALTER TABLE public.order_items
  DROP CONSTRAINT order_items_subtotal_match;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_subtotal_match
  CHECK (subtotal = round((quantity::numeric * unit_price) + COALESCE(personalization_cost, 0) - COALESCE(discount_amount, 0), 2));
