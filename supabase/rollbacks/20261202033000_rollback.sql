-- Rollback de 20261202033000_fix_kit_quote_assert_server_price_discount_sign
-- Devolve fn_kit_quote_assert_server_price exatamente como estava em producao
-- em 2026-12-02 (desconto SOMADO ao total). Reintroduz o erro de sinal descrito
-- na migration -- usar so para reverter regressao funcional.
-- O corpo abaixo e byte-a-byte o de producao (md5 do prosrc em LF:
-- 163d44b372cabc4772b254c1b3ff72eb).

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
    + coalesce((_quote->>'discount_amount')::numeric, 0)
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
