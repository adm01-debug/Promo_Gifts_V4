-- Migration: 20261201060002_kit_quote_server_fit_weight_min_qty
-- O servidor volta a conferir encaixe e peso do kit na caixa e passa a
-- conferir o pedido mínimo de cada item ao criar orçamento do Kit Maker.
--
-- Causa: a 20261128220000 (preço autoritativo) recriou
-- create_kit_quote_transactional a partir de um corpo anterior à 20261121203000
-- (KM2-099, encaixe/peso no servidor). As duas estão em schema_migrations, mas
-- a definição viva não contém mais fn_check_item_fits nem box_weight_kg: a
-- revalidação física sumiu sem ninguém pedir. O pedido mínimo
-- (vw_products_min_quantity.effective_min_quantity) nunca foi validado no
-- servidor: só o cliente confere (src/hooks/kit-builder/useKitMinQuantityValidation.ts,
-- chamado em src/pages/kit-builder/useKitBuilderQuote.ts:382). Itens 54, 52 e
-- 62 da auditoria de 2026-11-28.
--
-- Correção do bloco KM2-099: a versão de 2026-11-21 multiplicava volume e peso
-- pela quantidade da LINHA (item.quantity x kitQuantity), mas o cliente
-- (useKitFitsValidation.ts:49, weight.ts:27) usa a quantidade POR KIT. Com
-- 100 kits, qualquer kit era recusado. Aqui a quantidade por kit é a da linha
-- dividida pelo número de kits (quantidade da linha da caixa, que o cliente
-- grava como kitQuantity em useKitBuilderQuote.ts:241-247).
--
-- Verificado ao vivo (doufsxqlfjyuvxuezpln, 2026-12-01):
--   md5(replace(pg_get_functiondef(create_kit_quote_transactional), CR, '')) =
--   6fe71a2fb635feae0bdfff242946c295; SECURITY INVOKER; ACL postgres,
--   authenticated, service_role; kit_quote_requests = 0 linhas (fluxo sem uso
--   real ainda); 2.736 produtos ativos com effective_min_quantity > 1;
--   vw_products_min_quantity é security_invoker com SELECT para authenticated
--   (o servidor lê o mesmo mínimo que o cliente lê, com a mesma RLS).
--
-- Rollback: supabase/rollbacks/20261201060002_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT strpos(d,'fn_check_item_fits')>0, strpos(d,'box_weight_kg')>0,
--          strpos(d,'effective_min_quantity')>0, strpos(d,'fn_kit_quote_assert_server_price')>0
--   FROM pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure) d;  -- 4x true
--   SELECT has_function_privilege('authenticated','public.create_kit_quote_transactional(uuid,jsonb,jsonb)','EXECUTE');  -- true

DO $precondition$
DECLARE
  _definition text;
BEGIN
  IF to_regprocedure('public.create_kit_quote_transactional(uuid,jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.fn_kit_quote_assert_server_price(jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.fn_check_item_fits(uuid,uuid,numeric)') IS NULL
     OR to_regprocedure('public.create_quote_transactional(jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: Kit Maker quote functions are missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_products_min_quantity'
      AND column_name = 'effective_min_quantity'
  ) THEN
    RAISE EXCEPTION 'Precondition failed: vw_products_min_quantity.effective_min_quantity is required';
  END IF;

  SELECT pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure)
  INTO _definition;

  -- Drift guard: o corpo vivo tem de ser exatamente o da 20261128220000.
  IF md5(replace(_definition, E'\r', '')) <> '6fe71a2fb635feae0bdfff242946c295' THEN
    RAISE EXCEPTION 'Precondition failed: create_kit_quote_transactional drifted from 20261128220000; re-audit before replacing it';
  END IF;
END
$precondition$;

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
  -- Revalidação física (KM2-099) e pedido mínimo
  _box_id uuid;
  _box_max_weight_kg numeric;
  _kit_count integer;
  _items_weight_g bigint := 0;
  _item_weight_g integer;
  _used_liters numeric := 0;
  _fit record;
  _line_volume numeric;
  _line_product_id uuid;
  _line_name text;
  _line_qty integer;
  _per_kit_qty integer;
  _min_qty integer;
  _violations text[] := '{}';
  _min_violations text[] := '{}';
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
  -- Também garante que todo produto existe e está ativo antes das checagens
  -- abaixo.
  _server_total := public.fn_kit_quote_assert_server_price(_quote, _items);

  -- ------------------------------------------------------------------
  -- KM2-099: revalidação física do kit montado + pedido mínimo por item.
  -- A caixa entra como linha com product_type='packaging' (sort_order=0 no
  -- front) e quantidade = número de kits; os itens vêm em seguida com
  -- quantidade = item.quantity x número de kits. Encaixe e peso valem para
  -- UM kit (mesma regra de validateKitFitsForQuote e summarizeKitWeight);
  -- o pedido mínimo vale para a quantidade total da linha (mesma regra de
  -- validateKitMinQuantityForQuote, caixa fora).
  -- ------------------------------------------------------------------

  -- 1) Caixa (primeira linha packaging), carga útil e número de kits.
  SELECT p.id, p.box_weight_kg,
         greatest(1, coalesce(nullif(j.item->>'quantity','')::integer, 1))
    INTO _box_id, _box_max_weight_kg, _kit_count
    FROM jsonb_array_elements(_items) AS j(item)
    JOIN public.products p ON p.id = nullif(j.item->>'product_id','')::uuid
   WHERE p.product_type = 'packaging'
   ORDER BY coalesce(nullif(j.item->>'sort_order','')::integer, 0)
   LIMIT 1;

  _kit_count := coalesce(_kit_count, 1);

  -- 2) Linha a linha, na ordem do payload.
  FOR _item IN
    SELECT value FROM jsonb_array_elements(_items)
  LOOP
    _line_product_id := nullif(_item->>'product_id','')::uuid;
    _line_name := coalesce(_item->>'product_name','Item');
    _line_qty := greatest(1, coalesce(nullif(_item->>'quantity','')::integer, 1));
    IF _line_product_id IS NULL OR _line_product_id IS NOT DISTINCT FROM _box_id THEN
      CONTINUE;
    END IF;
    _per_kit_qty := greatest(1, ceil(_line_qty::numeric / _kit_count)::integer);

    -- Pedido mínimo: mesma fonte que o cliente (vw_products_min_quantity).
    SELECT coalesce(v.effective_min_quantity, 1)
      INTO _min_qty
      FROM public.vw_products_min_quantity v
     WHERE v.id = _line_product_id;
    IF coalesce(_min_qty, 1) > 1 AND _line_qty < _min_qty THEN
      _min_violations := array_append(_min_violations,
        format('%s (mín. %s, pedido %s)', _line_name, _min_qty, _line_qty));
    END IF;

    -- Peso: a caixa é o limite, não soma. Só soma peso conhecido (>0).
    SELECT max(p.weight_g)
      INTO _item_weight_g
      FROM public.products p
     WHERE p.id = _line_product_id;
    IF _item_weight_g IS NOT NULL AND _item_weight_g > 0 THEN
      _items_weight_g := _items_weight_g + (_item_weight_g::bigint * _per_kit_qty::bigint);
    END IF;

    -- Encaixe: mesmo loop sequencial do cliente; falha comprovada bloqueia.
    IF _box_id IS NOT NULL THEN
      SELECT * INTO _fit
        FROM public.fn_check_item_fits(_box_id, _line_product_id, _used_liters);
      _line_volume := coalesce(_fit.product_volume, 0) * _per_kit_qty;
      IF _fit.fits = FALSE
         OR (_per_kit_qty > 1 AND _fit.fits IS NOT NULL
             AND (_used_liters + _line_volume) > coalesce(_fit.packaging_volume, 0)) THEN
        _violations := array_append(_violations,
          format('%s (cabe: %s, volume: %sL)',
                 _line_name,
                 coalesce(_fit.fits::text, 'sem dados'),
                 round(coalesce(_line_volume,0), 2)));
      END IF;
      _used_liters := _used_liters + _line_volume;
    END IF;
  END LOOP;

  IF cardinality(_min_violations) > 0 THEN
    RAISE EXCEPTION 'Quantidade abaixo do mínimo em % item(ns): %. Ajuste as quantidades antes de criar o orçamento.',
      cardinality(_min_violations), array_to_string(_min_violations, '; ')
      USING ERRCODE = '23514';
  END IF;

  -- Violação comprovada de encaixe: rejeita (fail-closed p/ violação
  -- determinística; dados ausentes seguem fail-open como no front).
  IF _box_id IS NOT NULL AND cardinality(_violations) > 0 THEN
    RAISE EXCEPTION 'Kit nao cabe fisicamente na embalagem selecionada (KM2-099): %',
      array_to_string(_violations, '; ')
      USING ERRCODE = 'P0001';
  END IF;

  -- Sobrepeso comprovado (maxWeight = box_weight_kg*1000, mesma regra do front).
  IF _box_max_weight_kg IS NOT NULL AND _box_max_weight_kg > 0
     AND _items_weight_g > round(_box_max_weight_kg * 1000)::bigint THEN
    RAISE EXCEPTION 'Peso dos itens (% kg) excede a carga util da caixa (% kg) (KM2-099)',
      round(_items_weight_g / 1000.0, 1), round(_box_max_weight_kg, 1)
      USING ERRCODE = 'P0001';
  END IF;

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
  'Idempotent Kit Maker quote writer; persists Kit context, artwork URLs and the selected catalog variant, refuses payloads whose prices disagree with the product catalog, revalidates per-kit fit/weight in the box (KM2-099) and the minimum order quantity per item.';

DO $postcondition$
DECLARE
  _definition text;
BEGIN
  SELECT pg_get_functiondef('public.create_kit_quote_transactional(uuid,jsonb,jsonb)'::regprocedure)
  INTO _definition;
  IF strpos(_definition, 'fn_kit_quote_assert_server_price') = 0
     OR strpos(_definition, 'fn_check_item_fits') = 0
     OR strpos(_definition, 'box_weight_kg') = 0
     OR strpos(_definition, 'effective_min_quantity') = 0
     OR strpos(_definition, 'artwork_urls') = 0
     OR strpos(_definition, 'product_variant_id') = 0
     OR strpos(_definition, 'SET tags = _quote') = 0
     OR NOT has_function_privilege(
       'authenticated',
       'public.create_kit_quote_transactional(uuid,jsonb,jsonb)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Postcondition failed: Kit Maker server revalidation contract is incomplete';
  END IF;
END
$postcondition$;
