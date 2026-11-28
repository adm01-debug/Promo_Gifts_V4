-- P0 — preço autoritativo no servidor para o writer do Kit Maker.
--
-- Causa: `create_quote_transactional` grava `unit_price`, `subtotal` e `total`
-- exatamente como o navegador mandou (migration 20260828141100 :104,:107,:141-142).
-- A única conferência de preço do fluxo do Kit Builder roda no cliente
-- (`validateKitPricesForQuote`), então qualquer payload forjado — ou um catálogo
-- alterado entre a montagem e o salvamento — vira documento comercial com preço
-- inventado.
--
-- Escopo deliberado: o writer genérico NÃO é tocado. A migration
-- 20260912150000 documenta em :4-6 que ele "is deliberately left untouched:
-- other quote entry points retain their audited contract". Os outros pontos de
-- entrada enviam preço confirmado pelo vendedor de propósito. O Kit Maker, ao
-- contrário, só monta kit a partir do catálogo — o preço dele é sempre
-- `products.sale_price`, e é esse contrato que passa a ser verificado aqui.
--
-- Regra aplicada (idêntica à que o cliente já usa em `validateKitPricesForQuote`):
--   * cada `product_id` precisa existir, estar com `is_active = true`,
--     `is_deleted IS NOT TRUE` e ter `sale_price` preenchido;
--   * `unit_price` e `subtotal` do payload precisam bater, em centavos, com
--     `products.sale_price` e `sale_price * quantity`;
--   * o `total` do orçamento é recalculado no servidor a partir das linhas
--     validadas mais as personalizações de cada item (que já são gravadas hoje
--     e viram o `personalization_cost`).
--
-- Rollback em `supabase/rollbacks/20261128160000_rollback.sql`.

DO $precondition$
DECLARE
  _definition text;
BEGIN
  IF to_regprocedure('public.create_kit_quote_transactional(uuid,jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: create_kit_quote_transactional(uuid,jsonb,jsonb) is required';
  END IF;
  IF to_regprocedure('public.create_quote_transactional(jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: create_quote_transactional(jsonb,jsonb) is required';
  END IF;
  IF to_regclass('public.kit_quote_requests') IS NULL
     OR to_regclass('public.product_variants') IS NULL
     OR to_regclass('public.quote_items') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: kit_quote_requests, product_variants and quote_items are required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products'
      AND column_name = 'sale_price'
  ) THEN
    RAISE EXCEPTION 'Precondition failed: products.sale_price does not exist';
  END IF;

  SELECT pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure)
  INTO _definition;

  -- Drift guard: falha fechada se outro agente alterar este contrato antes do apply.
  IF strpos(_definition, 'public.create_quote_transactional(_quote, _items)') = 0
     OR strpos(_definition, 'kit_quote_requests') = 0
     OR strpos(_definition, 'payload_hash') = 0
     OR strpos(_definition, 'product_variant_id') = 0
     OR strpos(_definition, 'fn_kit_quote_assert_server_price') > 0 THEN
    RAISE EXCEPTION 'Precondition failed: Kit Maker quote wrapper drifted; re-audit before replacing it';
  END IF;
END
$precondition$;

-- Confere preço de todas as linhas e devolve o total recalculado no servidor.
-- SECURITY DEFINER porque o vendedor só enxerga produtos ativos pela RLS de
-- `products`; a comparação precisa enxergar o `sale_price` real do catálogo,
-- inclusive de um produto desativado depois da montagem (que é exatamente o
-- caso em que o salvamento tem de ser recusado).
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

REVOKE ALL ON FUNCTION public.fn_kit_quote_assert_server_price(jsonb, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_kit_quote_assert_server_price(jsonb, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_kit_quote_assert_server_price(jsonb, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_kit_quote_transactional(
  _request_id uuid,
  _quote jsonb,
  _items jsonb
)
RETURNS public.quotes
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  _actor_id uuid := auth.uid();
  _payload_hash text;
  _existing public.kit_quote_requests%ROWTYPE;
  _quote_result public.quotes;
  _item jsonb;
  _ordinality bigint;
  _variant_id uuid;
  _product_id uuid;
  _artwork_urls jsonb;
  _updated_count integer;
  _server_total numeric(14,2);
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required to create a Kit Maker quote'
      USING ERRCODE = '28000';
  END IF;

  IF _request_id IS NULL THEN
    RAISE EXCEPTION 'A request id is required for idempotent quote creation'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(_quote) IS DISTINCT FROM 'object'
     OR jsonb_typeof(_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid quote payload'
      USING ERRCODE = '22023';
  END IF;

  IF _quote ? 'tags' AND jsonb_typeof(_quote->'tags') <> 'object' THEN
    RAISE EXCEPTION 'Kit Maker quote tags must be a JSON object'
      USING ERRCODE = '22023';
  END IF;

  _payload_hash := md5(_quote::text || E'\n' || _items::text);

  -- Serializes equal request ids before the underlying writer is invoked.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(_actor_id::text || ':' || _request_id::text, 0)
  );

  SELECT *
  INTO _existing
  FROM public.kit_quote_requests
  WHERE request_id = _request_id
    AND user_id = _actor_id;

  IF FOUND THEN
    IF _existing.payload_hash <> _payload_hash THEN
      RAISE EXCEPTION 'The request id was already used with a different payload'
        USING ERRCODE = '22023';
    END IF;

    SELECT * INTO _quote_result
    FROM public.quotes
    WHERE id = _existing.quote_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Idempotency ledger references a missing quote'
        USING ERRCODE = '23503';
    END IF;

    RETURN _quote_result;
  END IF;

  -- P0: preço conferido contra o catálogo antes de qualquer escrita. Recusa
  -- aqui aborta a transação, então nenhum orçamento parcial fica gravado.
  _server_total := public.fn_kit_quote_assert_server_price(_quote, _items);

  SELECT * INTO _quote_result
  FROM public.create_quote_transactional(_quote, _items);

  -- O writer genérico copia o total do navegador; aqui ele é substituído pelo
  -- total apurado no servidor (e só aqui, sem mexer no contrato dos outros
  -- pontos de entrada de orçamento).
  IF round(coalesce(_quote_result.total, 0) * 100) <> round(_server_total * 100) THEN
    UPDATE public.quotes
    SET total = _server_total
    WHERE id = _quote_result.id
    RETURNING * INTO _quote_result;
  END IF;

  IF _quote ? 'tags' THEN
    UPDATE public.quotes
    SET tags = _quote->'tags'
    WHERE id = _quote_result.id;
  END IF;

  FOR _item, _ordinality IN
    SELECT value, ordinality
    FROM jsonb_array_elements(_items) WITH ORDINALITY
  LOOP
    IF _item ? 'artwork_urls' AND jsonb_typeof(_item->'artwork_urls') <> 'array' THEN
      RAISE EXCEPTION 'artwork_urls must be a JSON array'
        USING ERRCODE = '22023';
    END IF;

    _product_id := nullif(_item->>'product_id', '')::uuid;
    _variant_id := nullif(_item->>'product_variant_id', '')::uuid;
    _artwork_urls := CASE
      WHEN _item ? 'artwork_urls' THEN _item->'artwork_urls'
      ELSE '[]'::jsonb
    END;

    IF _variant_id IS NOT NULL AND NOT EXISTS (
      SELECT 1
      FROM public.product_variants variant
      WHERE variant.id = _variant_id
        AND variant.product_id = _product_id
    ) THEN
      RAISE EXCEPTION 'Selected variant does not belong to the quoted product'
        USING ERRCODE = '23503';
    END IF;

    UPDATE public.quote_items
    SET artwork_urls = _artwork_urls,
        product_variant_id = _variant_id
    WHERE quote_id = _quote_result.id
      AND sort_order = coalesce(nullif(_item->>'sort_order', '')::integer, _ordinality::integer - 1)
      AND product_id IS NOT DISTINCT FROM _product_id;

    GET DIAGNOSTICS _updated_count = ROW_COUNT;
    IF _updated_count <> 1 THEN
      RAISE EXCEPTION 'Kit Maker quote lineage could not match exactly one quote item (sort order %, product %)',
        coalesce(nullif(_item->>'sort_order', '')::integer, _ordinality::integer - 1),
        _product_id
        USING ERRCODE = '23505';
    END IF;
  END LOOP;

  INSERT INTO public.kit_quote_requests (request_id, user_id, quote_id, payload_hash)
  VALUES (_request_id, _actor_id, _quote_result.id, _payload_hash);

  RETURN _quote_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_kit_quote_transactional(uuid, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_kit_quote_transactional(uuid, jsonb, jsonb)
  TO authenticated;

COMMENT ON FUNCTION public.create_kit_quote_transactional(uuid, jsonb, jsonb) IS
  'Idempotent Kit Maker quote writer; persists Kit context, artwork URLs and the selected catalog variant, and refuses payloads whose prices disagree with the product catalog.';

DO $postcondition$
DECLARE
  _definition text;
BEGIN
  SELECT pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure)
  INTO _definition;
  IF strpos(_definition, 'fn_kit_quote_assert_server_price') = 0
     OR strpos(_definition, 'artwork_urls') = 0
     OR strpos(_definition, 'product_variant_id') = 0
     OR strpos(_definition, 'SET tags = _quote') = 0
     OR NOT has_function_privilege(
       'authenticated',
       'public.create_kit_quote_transactional(uuid,jsonb,jsonb)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Postcondition failed: Kit Maker price enforcement contract is incomplete';
  END IF;

  IF has_function_privilege(
       'anon',
       'public.fn_kit_quote_assert_server_price(jsonb,jsonb)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Postcondition failed: anon must not execute fn_kit_quote_assert_server_price';
  END IF;
END
$postcondition$;