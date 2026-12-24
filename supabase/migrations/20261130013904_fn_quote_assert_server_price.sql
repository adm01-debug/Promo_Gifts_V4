-- Migration: 20261130013904_fn_quote_assert_server_price
-- Valida no servidor o unit_price de itens de orçamento normal (não-kit)
-- contra o catálogo, mesmo padrão já aceito para orçamentos de kit.
--
-- Causa: create_quote_transactional grava unit_price/subtotal de
-- quote_items direto do JSON enviado pelo navegador
-- (coalesce((_item->>'unit_price')::numeric, 0)), sem conferir contra
-- products.sale_price. Um payload adulterado ou um carrinho com preço
-- desatualizado grava orçamento com preço abaixo do catálogo. O trigger
-- trg_quotes_recalc_from_items (fn_quotes_recalc_subtotal_from_items) já
-- recalcula subtotal/total de quotes a partir dos quote_items após o
-- insert -- então total e subtotal ficam consistentes ENTRE SI -- mas
-- nenhum dos dois é conferido contra o preço real do catálogo. Mesma
-- classe de problema que a PR #4215 corrigiu para create_kit_quote_transactional
-- (fn_kit_quote_assert_server_price), que nunca foi estendida ao fluxo
-- normal de orçamento (o que esta migration faz).
--
-- fn_quote_assert_server_price(_items) valida item a item: produto
-- existente, ativo, não deletado, com preço, e unit_price enviado igual
-- ao catálogo em centavos. Divergência levanta 23514 nomeando o item.
-- Desconto por linha continua suportado via discount_percentage/
-- discount_amount (colunas próprias de quote_items), não por alterar
-- unit_price -- mesma convenção que o kit já usa.
--
-- create_quote_with_discount_approval_transactional chama
-- create_quote_transactional internamente, então também passa a validar.
--
-- A chamada só roda quando _uid IS NOT NULL (usuário autenticado via
-- PostgREST/RPC) -- preserva o comentário já existente na função sobre
-- "chamadas internas sem auth.uid() preservam os IDs explícitos e
-- continuam sujeitas ao contexto/RLS do chamador".
--
-- Itens sem product_id (linha manual/texto livre) não são validados: não
-- há preço de catálogo contra o que conferir.
--
-- Rollback: supabase/rollbacks/20261130013904_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pos-apply:
--   SELECT proname FROM pg_proc WHERE proname = 'fn_quote_assert_server_price';
--   -- deve existir; INSERT de orçamento com unit_price divergente do
--   -- catálogo deve falhar com SQLSTATE 23514.

CREATE OR REPLACE FUNCTION public.fn_quote_assert_server_price(_items jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _item jsonb;
  _product_id uuid;
  _server_price numeric;
  _active boolean;
  _deleted boolean;
  _payload_unit numeric;
BEGIN
  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    _product_id := nullif(_item->>'product_id', '')::uuid;

    -- Linha manual/texto livre (sem produto do catálogo): nada a conferir.
    IF _product_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT p.sale_price, p.is_active, p.is_deleted
    INTO _server_price, _active, _deleted
    FROM public.products p
    WHERE p.id = _product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto "%" não existe mais no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _active IS NOT TRUE OR _deleted IS TRUE THEN
      RAISE EXCEPTION 'Produto "%" não está mais ativo no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    IF _server_price IS NULL THEN
      RAISE EXCEPTION 'Produto "%" está sem preço de venda no catálogo; revise o orçamento antes de salvar.',
        coalesce(_item->>'product_name', _product_id::text)
        USING ERRCODE = '23514';
    END IF;

    _payload_unit := coalesce((_item->>'unit_price')::numeric, 0);

    IF round(_payload_unit * 100) <> round(_server_price * 100) THEN
      RAISE EXCEPTION 'O preço de "%" mudou no catálogo (enviado %, atual %). Atualize o catálogo e confira o novo valor antes de criar o orçamento.',
        coalesce(_item->>'product_name', _product_id::text), _payload_unit, _server_price
        USING ERRCODE = '23514';
    END IF;
  END LOOP;
END;
$function$;

-- Grants: mesmo padrão de fn_kit_quote_assert_server_price (20261128220000).
-- SECURITY DEFINER sem REVOKE deixaria EXECUTE para PUBLIC por padrão.
REVOKE ALL ON FUNCTION public.fn_quote_assert_server_price(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_quote_assert_server_price(jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_quote_assert_server_price(jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_quote_assert_server_price(jsonb) IS
  'Valida no servidor o unit_price de itens de orçamento normal contra products.sale_price (em centavos). Levanta 23514 nomeando o item em divergência. Chamada por create_quote_transactional antes de qualquer insert.';


CREATE OR REPLACE FUNCTION public.create_quote_transactional(_quote jsonb, _items jsonb)
 RETURNS quotes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _new_quote    public.quotes;
  _new_quote_id uuid;
  _item         jsonb;
  _pers         jsonb;
  _new_item_id  uuid;
  _actor_id     uuid;
  _variant_id   uuid;
  _product_id   uuid;
  _selection_valid boolean;
  _uid          uuid := auth.uid();
  _org_id       uuid := nullif(_quote->>'organization_id', '')::uuid;
  _seller_id    uuid := nullif(_quote->>'seller_id', '')::uuid;
BEGIN
  IF jsonb_typeof(coalesce(_quote, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION '_quote must be a JSON object' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(_items, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION '_items must be a JSON array' USING ERRCODE = '22023';
  END IF;
  -- Usuários autenticados só podem usar uma organização à qual pertencem.
  -- Chamadas internas sem auth.uid() preservam os IDs explícitos e continuam
  -- sujeitas ao contexto/RLS do chamador porque a função é SECURITY INVOKER.
  IF _uid IS NOT NULL THEN
    IF _org_id IS NULL OR NOT public.user_is_org_member(_org_id) THEN
      SELECT uo.organization_id
      INTO _org_id
      FROM public.user_organizations uo
      WHERE uo.user_id = _uid
      ORDER BY uo.created_at ASC, uo.organization_id ASC
      LIMIT 1;
    END IF;

    IF _seller_id IS NULL THEN
      _seller_id := _uid;
    END IF;
  END IF;

  IF _org_id IS NULL THEN
    RAISE EXCEPTION 'Não foi possível determinar a organização do orçamento: usuário sem organização vinculada.'
      USING ERRCODE = '23502';
  END IF;

  -- P0: preço conferido contra o catálogo antes de qualquer escrita. Recusa
  -- aqui aborta a transação, então nenhum orçamento parcial fica gravado.
  -- Só para chamadas autenticadas via RPC (mesma guarda do bloco acima) --
  -- chamadas internas sem auth.uid() continuam sujeitas ao contexto/RLS do
  -- chamador, como já documentado.
  IF _uid IS NOT NULL THEN
    PERFORM public.fn_quote_assert_server_price(_items);
  END IF;

  INSERT INTO public.quotes (
    quote_number, client_id, contact_id,
    client_name, client_email, client_phone, client_company, client_cnpj,
    seller_id, created_by, organization_id, status,
    subtotal, discount_percent, discount_amount, total, negotiation_markup_percent,
    payment_method, payment_terms, delivery_time, shipping_type, shipping_cost,
    freight_plan, freight_mix_mode, show_freight_plan_to_client,
    notes, internal_notes, valid_until
  )
  VALUES (
    coalesce(_quote->>'quote_number', ''),
    nullif(_quote->>'client_id', '')::uuid,
    nullif(_quote->>'contact_id', '')::uuid,
    coalesce(_quote->>'client_name', ''),
    _quote->>'client_email',
    _quote->>'client_phone',
    _quote->>'client_company',
    nullif(_quote->>'client_cnpj', ''),
    _seller_id,
    coalesce(_uid, _seller_id),
    _org_id,
    coalesce(_quote->>'status', 'draft'),
    coalesce((_quote->>'subtotal')::numeric, 0),
    coalesce((_quote->>'discount_percent')::numeric, 0),
    coalesce((_quote->>'discount_amount')::numeric, 0),
    coalesce((_quote->>'total')::numeric, 0),
    coalesce((_quote->>'negotiation_markup_percent')::numeric, 0),
    _quote->>'payment_method',
    _quote->>'payment_terms',
    _quote->>'delivery_time',
    _quote->>'shipping_type',
    coalesce((_quote->>'shipping_cost')::numeric, 0),
    CASE WHEN _quote ? 'freight_plan' THEN nullif(_quote->>'freight_plan', '')::jsonb END,
    nullif(_quote->>'freight_mix_mode', ''),
    coalesce((_quote->>'show_freight_plan_to_client')::boolean, false),
    _quote->>'notes',
    _quote->>'internal_notes',
    nullif(_quote->>'valid_until', '')::date
  )
  RETURNING * INTO _new_quote;

  _new_quote_id := _new_quote.id;

  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    IF jsonb_typeof(_item) <> 'object' THEN
      RAISE EXCEPTION 'Each quote item must be a JSON object' USING ERRCODE = '22023';
    END IF;

    _product_id := nullif(_item->>'product_id', '')::uuid;
    _selection_valid := false;
    -- GUARD: identidade explícita; nunca inferir variante por SKU/cor. Linhas
    -- novas só aceitam produto/variante ativos. A FK mantém a identidade;
    -- endurecimento contra reassociação de product_id requer FK composta separada.
    _variant_id := nullif(_item->>'product_variant_id', '')::uuid;
    IF _variant_id IS NOT NULL THEN
      SELECT true INTO _selection_valid FROM public.product_variants v
      JOIN public.products p ON p.id=v.product_id
      WHERE v.id=_variant_id AND v.product_id=_product_id AND v.is_active
        AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL
      ;
      IF NOT coalesce(_selection_valid,false) THEN
        RAISE EXCEPTION 'Selected variant is inactive or does not belong to an active quoted product'
          USING ERRCODE = '23503';
      END IF;
    ELSIF _product_id IS NOT NULL THEN
      SELECT true INTO _selection_valid FROM public.products p
      WHERE p.id=_product_id AND p.is_active
        AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL
      ;
      IF NOT coalesce(_selection_valid,false) THEN
        RAISE EXCEPTION 'Selected product is inactive or deleted' USING ERRCODE='23503';
      END IF;
    END IF;
    IF _item ? 'artwork_urls' THEN
      IF jsonb_typeof(_item->'artwork_urls') <> 'array' OR jsonb_array_length(_item->'artwork_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'artwork_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'artwork_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'mockup_urls' THEN
      IF jsonb_typeof(_item->'mockup_urls') <> 'array' OR jsonb_array_length(_item->'mockup_urls') > 20
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'mockup_urls') e
           WHERE jsonb_typeof(e)<>'string' OR length(trim(both '"' from e::text))>2048 OR trim(both '"' from e::text) ~ '[[:space:]]') THEN
        RAISE EXCEPTION 'mockup_urls must contain at most 20 safe strings' USING ERRCODE='22023';
      END IF;
    END IF;
    IF _item ? 'personalizations' THEN
      IF jsonb_typeof(_item->'personalizations') <> 'array' THEN
        RAISE EXCEPTION 'personalizations must be a JSON array' USING ERRCODE='22023';
      END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'personalizations') p WHERE jsonb_typeof(p)<>'object') THEN
        RAISE EXCEPTION 'Each personalization must be a JSON object' USING ERRCODE='22023';
      END IF;
    END IF;

    INSERT INTO public.quote_items (
      quote_id, product_id, product_name, product_description, product_sku, product_image_url,
      has_personalization, personalization_config, personalization_cost,
      mockup_urls, artwork_urls, quantity, unit_price, subtotal,
      discount_percentage, discount_amount,
      color_name, color_hex, size_code, gender,
      sort_order, notes, kit_group_id, kit_name,
      price_confirmed_at, price_updated_at, price_freshness_threshold_days,
      bitrix_product_id, selected_packaging_id, selected_packaging_name,
      selected_packaging_unit_cost, product_variant_id
    )
    VALUES (
      _new_quote_id,
      _product_id,
      _item->>'product_name',
      _item->>'product_description',
      _item->>'product_sku',
      _item->>'product_image_url',
      coalesce((_item->>'has_personalization')::boolean,false),
      _item->'personalization_config',
      coalesce((_item->>'personalization_cost')::numeric,0),
      coalesce(_item->'mockup_urls','[]'::jsonb),
      coalesce(_item->'artwork_urls','[]'::jsonb),
      coalesce((_item->>'quantity')::integer, 0),
      coalesce((_item->>'unit_price')::numeric, 0),
      coalesce((_item->>'subtotal')::numeric, 0),
      coalesce((_item->>'discount_percentage')::numeric, 0),
      coalesce((_item->>'discount_amount')::numeric, 0),
      _item->>'color_name',
      _item->>'color_hex',
      nullif(_item->>'size_code', ''),
      nullif(_item->>'gender', ''),
      coalesce((_item->>'sort_order')::integer, 0),
      _item->>'notes',
      nullif(_item->>'kit_group_id', '')::uuid,
      nullif(_item->>'kit_name', ''),
      nullif(_item->>'price_confirmed_at', '')::timestamptz,
      nullif(_item->>'price_updated_at', '')::timestamptz,
      coalesce(nullif(_item->>'price_freshness_threshold_days', '')::integer, 60),
      nullif(_item->>'bitrix_product_id', ''),
      nullif(_item->>'selected_packaging_id','')::uuid,
      _item->>'selected_packaging_name',
      nullif(_item->>'selected_packaging_unit_cost','')::numeric,
      _variant_id
    )
    RETURNING id INTO _new_item_id;

    FOR _pers IN
      SELECT value
      FROM jsonb_array_elements(coalesce(_item->'personalizations', '[]'::jsonb))
    LOOP
      INSERT INTO public.quote_item_personalizations (
        quote_item_id, technique_id, technique_name,
        location_code, location_name,
        personalized_quantity, colors_count, positions_count,
        area_cm2, width_cm, height_cm,
        setup_cost, unit_cost, total_cost, notes
      )
      VALUES (
        _new_item_id,
        nullif(_pers->>'technique_id', '')::uuid,
        _pers->>'technique_name',
        _pers->>'location_code',
        _pers->>'location_name',
        nullif(_pers->>'personalized_quantity', '')::integer,
        coalesce((_pers->>'colors_count')::integer, 1),
        coalesce((_pers->>'positions_count')::integer, 1),
        nullif(_pers->>'area_cm2', '')::numeric,
        nullif(_pers->>'width_cm', '')::numeric,
        nullif(_pers->>'height_cm', '')::numeric,
        coalesce((_pers->>'setup_cost')::numeric, 0),
        coalesce((_pers->>'unit_cost')::numeric, 0),
        coalesce((_pers->>'total_cost')::numeric, 0),
        _pers->>'notes'
      );
    END LOOP;
  END LOOP;

  SELECT * INTO _new_quote FROM public.quotes WHERE id = _new_quote_id;

  _actor_id := coalesce(_uid, _seller_id);
  IF _actor_id IS NOT NULL THEN
    INSERT INTO public.quote_history (quote_id, user_id, action, description, metadata)
    VALUES (
      _new_quote_id,
      _actor_id,
      'created',
      format(
        'Orçamento %s criado com %s item(s) via RPC',
        _new_quote.quote_number,
        (SELECT count(*) FROM public.quote_items WHERE quote_id = _new_quote_id)
      ),
      jsonb_build_object(
        'status', _new_quote.status,
        'subtotal', _new_quote.subtotal,
        'total', _new_quote.total,
        'markup', _new_quote.negotiation_markup_percent,
        'n_items', (SELECT count(*) FROM public.quote_items WHERE quote_id = _new_quote_id)
      )
    );
  END IF;

  RETURN _new_quote;
END;
$function$;
