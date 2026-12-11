-- P0 #4 — Kit Maker: custo de personalização sem validação no servidor.
--
-- fn_kit_quote_assert_server_price já conferia produto, unit_price, subtotal de cada
-- linha e o total geral, mas somava `personalization_cost` (linha 81 do corpo original)
-- sem NENHUMA conferência. O navegador mandava o valor que quisesse e o total "fechava".
--
-- Agora cada item cujo `personalization_cost` é > 0 tem o bloco personalizations[0]
-- recalculado por fn_get_customization_price (mesma RPC que precifica a tela em
-- src/hooks/simulation/useCustomizationPrice.ts) e comparado centavo a centavo.
-- A validação roda sobre o jsonb recebido, antes de qualquer insert.
--
-- Rollback: supabase/rollbacks/20261207150000_valida_personalizacao_kit_servidor.sql

CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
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
  _pers jsonb;
  _pers_count integer;
  _technique_id uuid;
  _pers_qty integer;
  _colors integer;
  _width numeric;
  _height numeric;
  _price jsonb;
  _server_pers_total numeric;
  _payload_pers_total numeric;
  _payload_pers_unit numeric;
  _payload_setup numeric;
  _usa_dim boolean;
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

    -- Personalização: recalculada no servidor, nunca aceita do navegador.
    _personalization := round(coalesce((_item->>'personalization_cost')::numeric, 0), 2);
    _pers := _item->'personalizations';

    IF _personalization < 0 THEN
      RAISE EXCEPTION 'Item "%" tem custo de personalização negativo (%); revise o kit antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text), _personalization
        USING ERRCODE = '23514';
    END IF;

    IF _personalization > 0 OR (_pers IS NOT NULL AND jsonb_typeof(_pers) = 'array' AND jsonb_array_length(_pers) > 0) THEN
      _pers_count := CASE
        WHEN _pers IS NULL OR jsonb_typeof(_pers) <> 'array' THEN 0
        ELSE jsonb_array_length(_pers)
      END;

      IF _pers_count = 0 THEN
        RAISE EXCEPTION 'Item "%" cobra personalização (%) mas não informa a técnica aplicada; o preço não pode ser validado.',
          coalesce(_item->>'product_name', _product_id::text), _personalization
          USING ERRCODE = '23514';
      END IF;

      -- O writer grava uma linha por elemento de personalizations; o custo do item é a
      -- soma de total_cost de todas elas.
      _payload_pers_total := 0;
      FOR _pers IN SELECT value FROM jsonb_array_elements(_pers) LOOP
        _technique_id := nullif(_pers->>'technique_id', '')::uuid;

        IF _technique_id IS NULL THEN
          RAISE EXCEPTION 'Item "%" cobra personalização mas não informa a técnica aplicada; o preço não pode ser validado.',
            coalesce(_item->>'product_name', _product_id::text)
            USING ERRCODE = '23514';
        END IF;

        _pers_qty := coalesce((_pers->>'personalized_quantity')::integer, 0);
        _colors := greatest(coalesce((_pers->>'colors_count')::integer, 1), 1);
        _width := nullif(_pers->>'width_cm', '')::numeric;
        _height := nullif(_pers->>'height_cm', '')::numeric;

        -- Paridade com a tela (useCustomizationPriceReactive): largura/altura só entram
        -- no cálculo quando a técnica precifica por faixa dimensional; fora disso a RPC
        -- as ignoraria no preço mas ainda as validaria contra o limite da área.
        SELECT coalesce(t.usa_faixa_dimensional, false)
        INTO _usa_dim
        FROM public.print_area_techniques pat
        JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
        WHERE pat.id = _technique_id;

        IF _usa_dim IS NOT TRUE THEN
          _width := NULL;
          _height := NULL;
        END IF;

        -- 6º argumento da RPC é p_num_pontos (pontos de bordado, default 0); a tela não o
        -- envia, então o servidor também não (positions_count é só contagem de posições).
        _price := public.fn_get_customization_price(
          _technique_id,
          _pers_qty,
          _colors,
          _width,
          _height
        );

        IF coalesce((_price->>'success')::boolean, false) IS NOT TRUE THEN
          RAISE EXCEPTION 'Não foi possível precificar a personalização de "%": %.',
            coalesce(_item->>'product_name', _product_id::text),
            coalesce(_price->>'error', 'técnica não encontrada ou dimensões fora do limite')
            USING ERRCODE = '23514';
        END IF;

        _server_pers_total := round(coalesce((_price->>'total_cobrado')::numeric, 0), 2);
        _payload_pers_unit := round(coalesce((_pers->>'unit_cost')::numeric, 0), 4);
        _payload_setup := round(coalesce((_pers->>'setup_cost')::numeric, 0), 2);

        IF round(_payload_pers_unit * 10000) <> round(coalesce((_price->>'preco_unitario')::numeric, 0) * 10000) THEN
          RAISE EXCEPTION 'O preço unitário da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
            coalesce(_item->>'product_name', _product_id::text), _payload_pers_unit,
            coalesce((_price->>'preco_unitario')::numeric, 0)
            USING ERRCODE = '23514';
        END IF;

        IF round(_payload_setup * 100) <> round(coalesce((_price->>'setup_total')::numeric, 0) * 100) THEN
          RAISE EXCEPTION 'O custo de setup da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
            coalesce(_item->>'product_name', _product_id::text), _payload_setup,
            coalesce((_price->>'setup_total')::numeric, 0)
            USING ERRCODE = '23514';
        END IF;

        _payload_pers_total := _payload_pers_total + round(coalesce((_pers->>'total_cost')::numeric, 0), 2);
      END LOOP;

      IF _pers_count = 1
         AND round(_payload_pers_total * 100) <> round(_server_pers_total * 100) THEN
        RAISE EXCEPTION 'O total da personalização de "%" não confere (enviado %, calculado %). Recalcule o kit antes de criar o orçamento.',
          coalesce(_item->>'product_name', _product_id::text), _payload_pers_total, _server_pers_total
          USING ERRCODE = '23514';
      END IF;

      IF round(_personalization * 100) <> round(_payload_pers_total * 100) THEN
        RAISE EXCEPTION 'O custo de personalização de "%" não confere com as técnicas informadas (enviado %, soma das técnicas %).',
          coalesce(_item->>'product_name', _product_id::text), _personalization, _payload_pers_total
          USING ERRCODE = '23514';
      END IF;
    END IF;

    _lines_total := _lines_total
                  + _line_subtotal
                  + _personalization;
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

COMMENT ON FUNCTION public.fn_kit_quote_assert_server_price(jsonb, jsonb) IS
  'Valida preço do orçamento de kit no servidor: produto, unit_price, subtotal, total e personalização (recalculada por fn_get_customization_price). P0 #4.';