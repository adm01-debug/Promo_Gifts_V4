-- Migration: 20261227110000_numero_de_pedido_nao_repete
-- Rollback: supabase/rollbacks/20261227110000_rollback.sql
--
-- CAUSA (18/12/2026)
--   public.generate_order_number_v5, anexada a public.orders pelo gatilho trg_orders_gen_number
--   (BEFORE INSERT FOR EACH ROW), numera o pedido com count(*) + 1 sobre as linhas do ano:
--
--       SELECT count(*) + 1 INTO next_val FROM public.orders
--       WHERE order_number LIKE 'PED-' || year_suffix || '-%';
--
--   count(*) nao e monotonico, e orders tem orders_order_number_key UNIQUE (order_number). Duas
--   consequencias, ambas conferidas contra producao (doufsxqlfjyuvxuezpln):
--
--     1. Excluir um pedido trava a criacao de pedidos no ano. Com PED-26-0001..PED-26-0005, apagar o
--        PED-26-0003 deixa count(*) = 4; o proximo numero gerado vira PED-26-0005, que ja existe; a
--        UNIQUE recusa o INSERT (SQLSTATE 23505) e TODO pedido novo passa a falhar, de forma
--        permanente, ate alguem preencher a lacuna a mao.
--     2. Dois INSERT simultaneos leem o mesmo count(*) e geram o mesmo numero. O segundo morre na
--        mesma UNIQUE e o pedido se perde.
--
--   A ressalva ja estava registrada, sem acao, dentro do COMMENT de public.generate_order_number
--   (catalogo de funcoes de 2026-12-09): "Observacao para o dono: v5 vivo usa count(*)+1 (formato
--   PED-AA-NNNN), vulneravel a...".
--
-- O QUE MUDA
--   Somente o corpo de generate_order_number_v5:
--     - MAX(sufixo) + 1 no lugar de count(*) + 1, lendo apenas sufixos numericos (um numero fora do
--       padrao nao derruba mais a geracao com erro de conversao);
--     - pg_advisory_xact_lock por ano, que serializa a numeracao dentro da transacao e elimina a
--       corrida entre INSERT simultaneos.
--   Nao muda: nome, assinatura, LANGUAGE, SET search_path, atributo de seguranca (INVOKER, como hoje),
--   o gatilho trg_orders_gen_number, os GRANTs (authenticated/service_role/postgres EXECUTE, que o
--   CREATE OR REPLACE preserva) e o formato PED-AA-NNNN. Nenhum order_number ja gravado e tocado.
--   Em banco sem dados (replay do E40) o resultado e identico.

CREATE OR REPLACE FUNCTION public.generate_order_number_v5()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  year_suffix TEXT;
  prefixo     TEXT;
  next_val    INTEGER;
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    year_suffix := to_char(now(), 'YY');
    prefixo     := 'PED-' || year_suffix || '-';

    -- GUARD: serializa a numeracao deste ano dentro da transacao. Sem isso, dois INSERT simultaneos
    -- leem o mesmo maximo, geram o mesmo numero e o segundo morre em orders_order_number_key.
    PERFORM pg_advisory_xact_lock(hashtext('public.orders:order_number:' || year_suffix));

    -- GUARD: MAX(sufixo) + 1, nunca count(*) + 1. count(*) nao e monotonico; com ele, excluir um
    -- pedido fazia o proximo numero colidir com um numero existente e travava a criacao de pedidos.
    SELECT COALESCE(MAX(substring(o.order_number FROM char_length(prefixo) + 1)::INTEGER), 0) + 1
      INTO next_val
      FROM public.orders o
     WHERE o.order_number LIKE prefixo || '%'
       AND substring(o.order_number FROM char_length(prefixo) + 1) ~ '^[0-9]+$';

    NEW.order_number := prefixo || lpad(next_val::TEXT, 4, '0');
  END IF;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.generate_order_number_v5() IS
  'Gera orders.order_number no formato PED-AA-NNNN. Gatilho vivo: trg_orders_gen_number '
  '(BEFORE INSERT em orders). Usa MAX(sufixo)+1 sob pg_advisory_xact_lock por ano. '
  'NAO voltar para count(*)+1 (migration 20261227110000): count(*) nao e monotonico, e com '
  'orders_order_number_key UNIQUE uma unica exclusao de pedido travava a criacao de pedidos do ano.';
