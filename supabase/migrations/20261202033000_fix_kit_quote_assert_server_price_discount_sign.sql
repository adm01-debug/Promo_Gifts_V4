-- Migration: 20261202033000_fix_kit_quote_assert_server_price_discount_sign
-- Corrige o sinal do desconto no total apurado por fn_kit_quote_assert_server_price.
--
-- Causa: a funcao calculava
--   _server_total := round(_lines_total + discount_amount + shipping_cost, 2)
-- somando o desconto ao total. A convencao do resto do sistema e subtrair:
-- fn_quotes_recalc_subtotal_from_items (trigger trg_quotes_recalc_from_items,
-- definicao viva conferida em 2026-12-02) faz
--   _new_total := _new_subtotal - _disc_value + _ship_value;
-- e o front usa a mesma formula em calculateQuoteTotals.
--
-- Efeito: create_kit_quote_transactional chama esta funcao antes de qualquer
-- escrita e DEPOIS sobrescreve quotes.total com o valor devolvido
-- (pg_get_functiondef ao vivo, linhas 91 e 192-194). Com desconto diferente de
-- zero, o orcamento de kit ou (a) e recusado com 23514 porque o total do cliente
-- nao bate com o do servidor, ou (b) grava quotes.total INFLADO pelo valor do
-- desconto. Falha aberta, a favor da casa e contra o cliente.
--
-- Hoje o bug e latente, nao ativo: o Kit Maker manda discount_percent: 0 e
-- discount_amount: 0 fixos (src/pages/kit-builder/useKitBuilderQuote.ts:227-228),
-- e 0 orcamentos de kit existem em producao (kit_quote_requests = 0 linhas,
-- conferido em 2026-12-02). O conserto entra antes de o kit ganhar desconto,
-- nao depois.
--
-- Diff: UMA linha, o operador do termo do desconto. O resto do corpo e
-- byte-a-byte o de producao: md5(prosrc normalizado para LF) ao vivo =
-- 163d44b372cabc4772b254c1b3ff72eb, identico ao corpo em
-- supabase/migrations/20261128220000_kit_quote_server_authoritative_price.sql,
-- de onde esta migration parte.
--
-- NAO entra neste conserto (divergencia que falha FECHADA, registrada de
-- proposito): esta funcao soma shipping_cost sempre, enquanto
-- fn_quotes_recalc_subtotal_from_items so soma frete quando
-- shipping_type = 'fob_pre'. O Kit Maker nao envia shipping_cost (coalesce da 0),
-- e se um dia enviar com outro shipping_type o resultado e recusa com 23514,
-- nao total errado gravado. Alinhar as duas formulas de frete e trabalho
-- separado, com decisao de negocio sobre o frete do kit.
--
-- Grants: preservados por CREATE OR REPLACE (proacl ao vivo:
-- postgres=X, authenticated=X, service_role=X; sem anon, sem PUBLIC).
--
-- Rollback: supabase/rollbacks/20261202033000_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply:
--   SELECT position('- coalesce((_quote->>''discount_amount'')' in prosrc) > 0
--   FROM pg_proc WHERE oid = 'public.fn_kit_quote_assert_server_price(jsonb,jsonb)'::regprocedure;
--   -- deve devolver true

CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price(
  _quote jsonb,
  _items jsonb
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  _item jsonb;
  _product_id uuid;
  _quantity integer;
  _line_subtotal numeric(14,2);
  _lines_total numeric(14,2) := 0;
  _server_price numeric;
  _active boolean;
  _deleted boolean;
  _payload_unit numeric;
  _payload_subtotal numeric;
  _client_total numeric;
  _server_total numeric;
  _personalization numeric(14,2);
BEGIN
  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    _product_id := nullif(_item->>'product_id', '')::uuid;
    _quantity := coalesce((_item->>'quantity')::integer, 0);

    IF _product_id IS NULL THEN
      RAISE EXCEPTION 'Item "%" não informa produto do catálogo; o preço não pode ser validado.',
        coalesce(_item->>'product_name', '(sem nome)')
        USING ERRCODE = '23514';
    END IF;

    IF _quantity <= 0 THEN
      RAISE EXCEPTION 'Item "%" tem quantidade inválida (%); o preço não pode ser validado.',
        coalesce(_item->>'product_name', _product_id::text), _quantity
        USING ERRCODE = '23514';
    END IF;

    SELECT p.sale_price, p.is_active, p.is_deleted
    INTO _server_price, _active, _deleted
    FROM public.products p
    WHERE p.id = _product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto % não existe mais no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _active IS NOT TRUE OR _deleted IS TRUE THEN
      RAISE EXCEPTION 'Produto "%" não está mais ativo no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _server_price IS NULL THEN
      RAISE EXCEPTION 'Produto "%" está sem preço de venda no catálogo; revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    _payload_unit := coalesce((_item->>'unit_price')::numeric, 0);
    _payload_subtotal := coalesce((_item->>'subtotal')::numeric, 0);
    _line_subtotal := round(_server_price * _quantity, 2);

    IF round(_payload_unit * 100) <> round(_server_price * 100) THEN
      RAISE EXCEPTION 'O preço de "%" mudou no catálogo (enviado %, atual %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_unit, _server_price
        USING ERRCODE = '23514';
    END IF;

    IF round(_payload_subtotal * 100) <> round(_line_subtotal * 100) THEN
      RAISE EXCEPTION 'O subtotal de "%" não confere com o catálogo (enviado %, esperado %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_subtotal, _line_subtotal
        USING ERRCODE = '23514';
    END IF;

    -- personalization_cost já é o total da personalização da linha: o cliente
    -- o calcula com itemPersonalizationCost (estimatedPrice x quantidade, ou
    -- totalPrice quando a área já foi precificada). personalizations[] é o
    -- detalhamento dessa mesma cobrança, então somar os dois dobraria o valor.
    -- Não é validado contra catálogo: o preço vem de fornecedor.
    _lines_total := _lines_total
                  + _line_subtotal
                  + round(coalesce((_item->>'personalization_cost')::numeric, 0), 2);
  END LOOP;

  _client_total := coalesce((_quote->>'total')::numeric, 0);
  _server_total := round(
    _lines_total
    - coalesce((_quote->>'discount_amount')::numeric, 0)
    + coalesce((_quote->>'shipping_cost')::numeric, 0),
    2
  );

  IF round(_client_total * 100) <> round(_server_total * 100) THEN
    RAISE EXCEPTION 'O total do orçamento não confere com o catálogo (enviado %, calculado %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
      _client_total, _server_total
      USING ERRCODE = '23514';
  END IF;

  RETURN _server_total;
END;
$function$;
