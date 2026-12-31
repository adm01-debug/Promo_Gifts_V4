-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103221000_gravacao_do_fornecedor.sql
-- As tabelas de regra e historico e as colunas do orcamento ficam (nada e apagado); so deixam de ser usadas.
-- Item ja gravado com o preco do fornecedor passa a ser recusado se a tela regravar: publique antes o site anterior.
drop trigger if exists trg_quote_items_gravacao on public.quote_items;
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
    PERFORM public.fn_quote_assert_personalization_price(_items);
  END IF;

  INSERT INTO public.quotes (
    quote_number, client_id, contact_id,
    client_name, client_email, client_phone, client_company, client_cnpj,
    seller_id, created_by, organization_id, status,
    subtotal, discount_percent, discount_amount, total, negotiation_markup_percent,
    payment_method, payment_terms, delivery_time, shipping_type, shipping_cost,
    freight_plan, freight_mix_mode, show_freight_plan_to_client,
    notes, internal_notes, valid_until, estimated_delivery_days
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
    nullif(_quote->>'valid_until', '')::date,
    nullif(_quote->>'estimated_delivery_days', '')::integer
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

CREATE OR REPLACE FUNCTION public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer DEFAULT NULL::integer)
 RETURNS quotes
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _updated_quote public.quotes;
  _current_version integer;
  _prev_status text;
  _prev_total numeric;
  _item jsonb;
  _pers jsonb;
  _item_id uuid;
  _actor_id uuid;
  _action text;
  _desc text;
  _variant_id uuid;
  _effective_product_id uuid;
  _existing public.quote_items%ROWTYPE;
  _seen_ids uuid[] := '{}'::uuid[];
  _removed_ids uuid[] := '{}'::uuid[];
  _matches integer;
  _selection_valid boolean;
BEGIN
  IF jsonb_typeof(coalesce(_quote_patch,'{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION '_quote_patch must be a JSON object' USING ERRCODE='22023';
  END IF;
  IF jsonb_typeof(coalesce(_items,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION '_items must be a JSON array' USING ERRCODE='22023';
  END IF;
  IF _quote_patch ? '_removed_item_ids' THEN
    IF jsonb_typeof(_quote_patch->'_removed_item_ids') <> 'array' THEN
      RAISE EXCEPTION '_removed_item_ids must be a JSON array' USING ERRCODE='22023';
    END IF;
    BEGIN
      SELECT coalesce(array_agg(value::text::uuid),'{}'::uuid[])
      INTO _removed_ids
      FROM jsonb_array_elements_text(_quote_patch->'_removed_item_ids');
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION '_removed_item_ids contains an invalid UUID' USING ERRCODE='22023';
    END;
    IF cardinality(_removed_ids) <> cardinality(ARRAY(SELECT DISTINCT unnest(_removed_ids))) THEN
      RAISE EXCEPTION '_removed_item_ids contains duplicates' USING ERRCODE='22023';
    END IF;
  END IF;

  SELECT version,status,total INTO _current_version,_prev_status,_prev_total
  FROM public.quotes WHERE id=_quote_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado: %',_quote_id USING ERRCODE='P0002'; END IF;
  IF auth.uid() IS NOT NULL AND _expected_version IS NULL THEN
    RAISE EXCEPTION '_expected_version is required for authenticated updates' USING ERRCODE='22023';
  END IF;
  IF _expected_version IS NOT NULL AND _current_version <> _expected_version THEN
    RAISE EXCEPTION 'Outra pessoa mudou este orçamento. Abra de novo para ver a versão atual.' USING ERRCODE='PT409';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(_removed_ids) rid
    WHERE NOT EXISTS (SELECT 1 FROM public.quote_items qi WHERE qi.id=rid AND qi.quote_id=_quote_id)
  ) THEN RAISE EXCEPTION 'Removed item id does not belong to this quote' USING ERRCODE='22023'; END IF;

  IF auth.uid() IS NOT NULL THEN
    PERFORM public.fn_quote_assert_server_price(_items);
    PERFORM public.fn_quote_assert_personalization_price(_items);
  END IF;

  UPDATE public.quotes SET
    client_id=coalesce(nullif(_quote_patch->>'client_id',''),client_id::text)::uuid,
    contact_id=CASE WHEN _quote_patch ? 'contact_id' THEN nullif(_quote_patch->>'contact_id','')::uuid ELSE contact_id END,
    client_name=coalesce(nullif(_quote_patch->>'client_name',''),client_name),
    client_email=coalesce(_quote_patch->>'client_email',client_email),
    client_phone=coalesce(_quote_patch->>'client_phone',client_phone),
    client_company=coalesce(_quote_patch->>'client_company',client_company),
    client_cnpj=CASE WHEN _quote_patch ? 'client_cnpj'
                     THEN nullif(_quote_patch->>'client_cnpj','')
                     ELSE client_cnpj END,
    status=coalesce(_quote_patch->>'status',status),
    shipping_type=coalesce(_quote_patch->>'shipping_type',shipping_type),
    shipping_cost=coalesce((_quote_patch->>'shipping_cost')::numeric,shipping_cost),
    payment_method=coalesce(_quote_patch->>'payment_method',payment_method),
    payment_terms=coalesce(_quote_patch->>'payment_terms',payment_terms),
    delivery_time=CASE WHEN _quote_patch ? 'delivery_time' THEN nullif(_quote_patch->>'delivery_time','') ELSE delivery_time END,
    freight_plan=CASE WHEN _quote_patch ? 'freight_plan' THEN nullif(_quote_patch->>'freight_plan','')::jsonb ELSE freight_plan END,
    freight_mix_mode=CASE WHEN _quote_patch ? 'freight_mix_mode' THEN nullif(_quote_patch->>'freight_mix_mode','') ELSE freight_mix_mode END,
    show_freight_plan_to_client=CASE WHEN _quote_patch ? 'show_freight_plan_to_client' THEN coalesce((_quote_patch->>'show_freight_plan_to_client')::boolean,false) ELSE show_freight_plan_to_client END,
    notes=CASE WHEN _quote_patch ? 'notes' THEN _quote_patch->>'notes' ELSE notes END,
    internal_notes=CASE WHEN _quote_patch ? 'internal_notes' THEN _quote_patch->>'internal_notes' ELSE internal_notes END,
    discount_percent=coalesce((_quote_patch->>'discount_percent')::numeric,discount_percent),
    discount_amount=coalesce((_quote_patch->>'discount_amount')::numeric,discount_amount),
    subtotal=coalesce((_quote_patch->>'subtotal')::numeric,subtotal),
    total=coalesce((_quote_patch->>'total')::numeric,total),
    negotiation_markup_percent=coalesce((_quote_patch->>'negotiation_markup_percent')::numeric,negotiation_markup_percent),
    valid_until=CASE WHEN _quote_patch ? 'valid_until' THEN nullif(_quote_patch->>'valid_until','')::date ELSE valid_until END,
    estimated_delivery_days=CASE WHEN _quote_patch ? 'estimated_delivery_days' THEN nullif(_quote_patch->>'estimated_delivery_days','')::integer ELSE estimated_delivery_days END,
    updated_at=now()
  WHERE id=_quote_id RETURNING * INTO _updated_quote;

  FOR _item IN SELECT value FROM jsonb_array_elements(coalesce(_items,'[]'::jsonb)) LOOP
    IF jsonb_typeof(_item) <> 'object' THEN
      RAISE EXCEPTION 'Each quote item must be a JSON object' USING ERRCODE='22023';
    END IF;
    _existing := NULL;
    BEGIN _item_id := nullif(_item->>'id','')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'quote item id is invalid' USING ERRCODE='22023';
    END;
    IF _item_id IS NOT NULL THEN
      SELECT * INTO _existing FROM public.quote_items
      WHERE id=_item_id AND quote_id=_quote_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Item id does not belong to this quote' USING ERRCODE='22023'; END IF;
    ELSE
      SELECT count(*) INTO _matches FROM public.quote_items qi
      WHERE qi.quote_id=_quote_id
        AND qi.product_id::text IS NOT DISTINCT FROM nullif(_item->>'product_id','')
        AND qi.product_sku IS NOT DISTINCT FROM _item->>'product_sku'
        AND qi.color_name IS NOT DISTINCT FROM _item->>'color_name'
        AND qi.size_code IS NOT DISTINCT FROM nullif(_item->>'size_code','')
        AND qi.kit_group_id::text IS NOT DISTINCT FROM nullif(_item->>'kit_group_id','');
      IF _matches > 1 THEN
        RAISE EXCEPTION 'Ambiguous legacy item: send quote item id' USING ERRCODE='22023';
      ELSIF _matches=1 THEN
        SELECT * INTO _existing FROM public.quote_items qi
        WHERE qi.quote_id=_quote_id
          AND qi.product_id::text IS NOT DISTINCT FROM nullif(_item->>'product_id','')
          AND qi.product_sku IS NOT DISTINCT FROM _item->>'product_sku'
          AND qi.color_name IS NOT DISTINCT FROM _item->>'color_name'
          AND qi.size_code IS NOT DISTINCT FROM nullif(_item->>'size_code','')
          AND qi.kit_group_id::text IS NOT DISTINCT FROM nullif(_item->>'kit_group_id','') FOR UPDATE;
        _item_id := _existing.id;
      END IF;
    END IF;
    IF _item_id IS NOT NULL THEN
      IF _item_id=ANY(_seen_ids) THEN RAISE EXCEPTION 'Duplicate quote item identity' USING ERRCODE='22023'; END IF;
      IF _item_id=ANY(_removed_ids) THEN RAISE EXCEPTION 'Item cannot be retained and removed in the same request' USING ERRCODE='22023'; END IF;
      _seen_ids := array_append(_seen_ids,_item_id);
    END IF;

    _effective_product_id := CASE WHEN _item ? 'product_id' THEN nullif(_item->>'product_id','')::uuid ELSE _existing.product_id END;
    IF _existing.id IS NOT NULL AND _effective_product_id IS DISTINCT FROM _existing.product_id
       AND (NOT (_item ? 'product_variant_id') OR NOT (_item ? 'artwork_urls')) THEN
      RAISE EXCEPTION 'Changing product requires explicit variant and artwork payload' USING ERRCODE='22023';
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
      IF jsonb_typeof(_item->'personalizations') <> 'array' THEN RAISE EXCEPTION 'personalizations must be a JSON array' USING ERRCODE='22023'; END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(_item->'personalizations') p WHERE jsonb_typeof(p)<>'object') THEN
        RAISE EXCEPTION 'Each personalization must be a JSON object' USING ERRCODE='22023';
      END IF;
    END IF;

    _variant_id := CASE WHEN _item ? 'product_variant_id' THEN nullif(_item->>'product_variant_id','')::uuid ELSE _existing.product_variant_id END;
    _selection_valid := false;
    IF _variant_id IS NOT NULL THEN
      IF _existing.id IS NULL OR _variant_id IS DISTINCT FROM _existing.product_variant_id OR _effective_product_id IS DISTINCT FROM _existing.product_id THEN
        SELECT true INTO _selection_valid FROM public.product_variants v JOIN public.products p ON p.id=v.product_id
        WHERE v.id=_variant_id AND v.product_id=_effective_product_id AND v.is_active
          AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL;
      ELSE
        SELECT true INTO _selection_valid FROM public.product_variants v WHERE v.id=_variant_id AND v.product_id=_effective_product_id;
      END IF;
      IF NOT coalesce(_selection_valid,false) THEN RAISE EXCEPTION 'Selected variant is inactive or does not belong to an active quoted product' USING ERRCODE='23503'; END IF;
    ELSIF _effective_product_id IS NOT NULL AND (_existing.id IS NULL OR _effective_product_id IS DISTINCT FROM _existing.product_id) THEN
      SELECT true INTO _selection_valid FROM public.products p WHERE p.id=_effective_product_id
        AND p.is_active AND NOT coalesce(p.is_deleted,false) AND p.deleted_at IS NULL;
      IF NOT coalesce(_selection_valid,false) THEN RAISE EXCEPTION 'Selected product is inactive or deleted' USING ERRCODE='23503'; END IF;
    END IF;

    IF _existing.id IS NULL THEN
      INSERT INTO public.quote_items (
        quote_id,product_id,product_name,product_description,product_sku,product_image_url,
        has_personalization,personalization_config,personalization_cost,mockup_urls,artwork_urls,
        quantity,unit_price,discount_percentage,discount_amount,subtotal,color_name,color_hex,
        size_code,gender,sort_order,notes,kit_group_id,kit_name,price_confirmed_at,price_updated_at,
        price_freshness_threshold_days,bitrix_product_id,selected_packaging_id,
        selected_packaging_name,selected_packaging_unit_cost,product_variant_id
      ) VALUES (
        _quote_id,_effective_product_id,_item->>'product_name',_item->>'product_description',
        _item->>'product_sku',_item->>'product_image_url',coalesce((_item->>'has_personalization')::boolean,false),
        _item->'personalization_config',coalesce((_item->>'personalization_cost')::numeric,0),
        coalesce(_item->'mockup_urls','[]'::jsonb),coalesce(_item->'artwork_urls','[]'::jsonb),
        coalesce((_item->>'quantity')::integer,0),coalesce((_item->>'unit_price')::numeric,0),
        coalesce((_item->>'discount_percentage')::numeric,0),coalesce((_item->>'discount_amount')::numeric,0),
        coalesce((_item->>'subtotal')::numeric,0),_item->>'color_name',_item->>'color_hex',
        nullif(_item->>'size_code',''),nullif(_item->>'gender',''),coalesce((_item->>'sort_order')::integer,0),
        _item->>'notes',nullif(_item->>'kit_group_id','')::uuid,nullif(_item->>'kit_name',''),
        nullif(_item->>'price_confirmed_at','')::timestamptz,nullif(_item->>'price_updated_at','')::timestamptz,
        coalesce(nullif(_item->>'price_freshness_threshold_days','')::integer,60),nullif(_item->>'bitrix_product_id',''),
        nullif(_item->>'selected_packaging_id','')::uuid,_item->>'selected_packaging_name',
        nullif(_item->>'selected_packaging_unit_cost','')::numeric,_variant_id
      ) RETURNING id INTO _item_id;
      _seen_ids := array_append(_seen_ids,_item_id);
    ELSE
      UPDATE public.quote_items SET
        product_id=_effective_product_id,
        product_name=CASE WHEN _item ? 'product_name' THEN _item->>'product_name' ELSE product_name END,
        product_description=CASE WHEN _item ? 'product_description' THEN _item->>'product_description' ELSE product_description END,
        product_sku=CASE WHEN _item ? 'product_sku' THEN _item->>'product_sku' ELSE product_sku END,
        product_image_url=CASE WHEN _item ? 'product_image_url' THEN _item->>'product_image_url' ELSE product_image_url END,
        has_personalization=CASE WHEN _item ? 'has_personalization' THEN (_item->>'has_personalization')::boolean ELSE has_personalization END,
        personalization_config=CASE WHEN _item ? 'personalization_config' THEN _item->'personalization_config' ELSE personalization_config END,
        personalization_cost=CASE WHEN _item ? 'personalization_cost' THEN (_item->>'personalization_cost')::numeric ELSE personalization_cost END,
        mockup_urls=CASE WHEN _item ? 'mockup_urls' THEN _item->'mockup_urls' ELSE mockup_urls END,
        artwork_urls=CASE WHEN _item ? 'artwork_urls' THEN _item->'artwork_urls' ELSE artwork_urls END,
        quantity=CASE WHEN _item ? 'quantity' THEN (_item->>'quantity')::integer ELSE quantity END,
        unit_price=CASE WHEN _item ? 'unit_price' THEN (_item->>'unit_price')::numeric ELSE unit_price END,
        discount_percentage=CASE WHEN _item ? 'discount_percentage' THEN (_item->>'discount_percentage')::numeric ELSE discount_percentage END,
        discount_amount=CASE WHEN _item ? 'discount_amount' THEN (_item->>'discount_amount')::numeric ELSE discount_amount END,
        color_name=CASE WHEN _item ? 'color_name' THEN _item->>'color_name' ELSE color_name END,
        color_hex=CASE WHEN _item ? 'color_hex' THEN _item->>'color_hex' ELSE color_hex END,
        size_code=CASE WHEN _item ? 'size_code' THEN nullif(_item->>'size_code','') ELSE size_code END,
        gender=CASE WHEN _item ? 'gender' THEN nullif(_item->>'gender','') ELSE gender END,
        sort_order=CASE WHEN _item ? 'sort_order' THEN (_item->>'sort_order')::integer ELSE sort_order END,
        notes=CASE WHEN _item ? 'notes' THEN _item->>'notes' ELSE notes END,
        kit_group_id=CASE WHEN _item ? 'kit_group_id' THEN nullif(_item->>'kit_group_id','')::uuid ELSE kit_group_id END,
        kit_name=CASE WHEN _item ? 'kit_name' THEN nullif(_item->>'kit_name','') ELSE kit_name END,
        price_confirmed_at=CASE WHEN _item ? 'price_confirmed_at' THEN nullif(_item->>'price_confirmed_at','')::timestamptz ELSE price_confirmed_at END,
        price_updated_at=CASE WHEN _item ? 'price_updated_at' THEN nullif(_item->>'price_updated_at','')::timestamptz ELSE price_updated_at END,
        price_freshness_threshold_days=CASE WHEN _item ? 'price_freshness_threshold_days' THEN nullif(_item->>'price_freshness_threshold_days','')::integer ELSE price_freshness_threshold_days END,
        bitrix_product_id=CASE WHEN _item ? 'bitrix_product_id' THEN nullif(_item->>'bitrix_product_id','') ELSE bitrix_product_id END,
        selected_packaging_id=CASE WHEN _item ? 'selected_packaging_id' THEN nullif(_item->>'selected_packaging_id','')::uuid ELSE selected_packaging_id END,
        selected_packaging_name=CASE WHEN _item ? 'selected_packaging_name' THEN _item->>'selected_packaging_name' ELSE selected_packaging_name END,
        selected_packaging_unit_cost=CASE WHEN _item ? 'selected_packaging_unit_cost' THEN nullif(_item->>'selected_packaging_unit_cost','')::numeric ELSE selected_packaging_unit_cost END,
        product_variant_id=_variant_id,updated_at=now()
      WHERE id=_item_id AND quote_id=_quote_id;
    END IF;

    IF _item ? 'personalizations' THEN
      DELETE FROM public.quote_item_personalizations WHERE quote_item_id=_item_id;
      FOR _pers IN SELECT value FROM jsonb_array_elements(_item->'personalizations') LOOP
        INSERT INTO public.quote_item_personalizations (
          quote_item_id,technique_id,technique_name,location_code,location_name,
          personalized_quantity,colors_count,positions_count,area_cm2,width_cm,height_cm,
          setup_cost,unit_cost,total_cost,notes
        ) VALUES (
          _item_id,nullif(_pers->>'technique_id','')::uuid,_pers->>'technique_name',
          _pers->>'location_code',_pers->>'location_name',nullif(_pers->>'personalized_quantity','')::integer,
          coalesce((_pers->>'colors_count')::integer,1),coalesce((_pers->>'positions_count')::integer,1),
          nullif(_pers->>'area_cm2','')::numeric,nullif(_pers->>'width_cm','')::numeric,
          nullif(_pers->>'height_cm','')::numeric,coalesce((_pers->>'setup_cost')::numeric,0),
          coalesce((_pers->>'unit_cost')::numeric,0),coalesce((_pers->>'total_cost')::numeric,0),_pers->>'notes'
        );
      END LOOP;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.quote_items qi WHERE qi.quote_id=_quote_id
      AND NOT (qi.id=ANY(_seen_ids)) AND NOT (qi.id=ANY(_removed_ids))
  ) THEN RAISE EXCEPTION 'Every omitted persisted item must be listed in _removed_item_ids' USING ERRCODE='22023'; END IF;
  DELETE FROM public.quote_items qi WHERE qi.quote_id=_quote_id AND qi.id=ANY(_removed_ids);

  SELECT * INTO _updated_quote FROM public.quotes WHERE id=_quote_id;
  IF _updated_quote.version=_current_version THEN
    UPDATE public.quotes SET version=_current_version+1,updated_at=now()
    WHERE id=_quote_id AND version=_current_version RETURNING * INTO _updated_quote;
    IF NOT FOUND THEN RAISE EXCEPTION 'Outra pessoa mudou os itens deste orçamento. Abra de novo para ver a versão atual.' USING ERRCODE='PT409'; END IF;
  END IF;
  IF _updated_quote.version <> _current_version+1 THEN
    RAISE EXCEPTION 'Version must advance exactly once per transaction' USING ERRCODE='PT409';
  END IF;

  _actor_id := coalesce(auth.uid(),_updated_quote.seller_id);
  IF _actor_id IS NOT NULL THEN
    IF _prev_status IS DISTINCT FROM _updated_quote.status THEN
      _action := 'status_changed';
      _desc := format('Status alterado de "%s" para "%s" no %s',_prev_status,_updated_quote.status,_updated_quote.quote_number);
    ELSE
      _action := 'updated';
      _desc := format('Orçamento %s editado (total: R$ %s)',_updated_quote.quote_number,_updated_quote.total);
    END IF;
    INSERT INTO public.quote_history (quote_id,user_id,action,description,metadata)
    VALUES (_quote_id,_actor_id,_action,_desc,jsonb_build_object(
      'prev_status',_prev_status,'new_status',_updated_quote.status,'prev_total',_prev_total,
      'new_total',_updated_quote.total,'markup',_updated_quote.negotiation_markup_percent,
      'n_items',(SELECT count(*) FROM public.quote_items WHERE quote_id=_quote_id),
      'removed_item_ids',to_jsonb(_removed_ids),'optimistic_lock_used',(_expected_version IS NOT NULL)
    ));
  END IF;
  RETURN _updated_quote;
END;
$function$;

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

CREATE OR REPLACE FUNCTION public.fn_quote_items_catalog_price()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  if tg_op = 'UPDATE'
     and new.product_id is not distinct from old.product_id
     and new.unit_price is not distinct from old.unit_price then
    return new;
  end if;
  -- item digitado a mao, sem produto do catalogo: preco livre, como hoje na tela
  if new.product_id is null then
    return new;
  end if;
  if auth.uid() is null or public.is_supervisor_or_above(auth.uid()) then
    return new;
  end if;
  perform public.fn_quote_assert_server_price(jsonb_build_array(jsonb_build_object(
    'product_id', new.product_id, 'product_name', new.product_name, 'unit_price', new.unit_price)));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_non_admin_quote_item_price_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
BEGIN
  -- INSERTs e mudanças sem auth context (service_role / jobs) passam direto.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  -- Se unit_price não mudou, nada a validar.
  IF NEW.unit_price IS NOT DISTINCT FROM OLD.unit_price THEN
    RETURN NEW;
  END IF;

  -- Verifica privilégio (admin OU supervisor OU can_view_all_sales).
  BEGIN
    v_is_admin := public.has_role(v_uid, 'admin'::app_role)
               OR public.has_role(v_uid, 'supervisor'::app_role)
               OR public.can_view_all_sales();
  EXCEPTION WHEN OTHERS THEN
    v_is_admin := false;
  END;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Preço unitário (unit_price) não pode ser alterado por este usuário. O preço vem do catálogo e é somente leitura.'
      USING ERRCODE = '42501', HINT = 'Solicite a um administrador para ajustar o preço, se necessário.';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_motivos_de_aprovacao(p_quote_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  v_regras public.quote_commercial_rules%rowtype;
  v_motivos text[] := '{}';
  v_codigo text;
  v_area uuid;
  v_preco jsonb;
  r record;
begin
  select * into v_regras from public.quote_commercial_rules limit 1;
  select v_motivos || coalesce(array_agg(case when i.product_id is null then 'item_manual' else 'item_diferente_do_catalogo' end), '{}')
    into v_motivos
    from public.fn_quote_itens_fora_do_catalogo(p_quote_id) x
    join public.quote_items i on i.id = x.item_id
   where case when i.product_id is null then v_regras.manual_item_mode else v_regras.catalog_name_mode end = 'pede_aprovacao';
  if v_regras.engraving_price_mode is distinct from 'pede_aprovacao' then
    return (select coalesce(array_agg(distinct m order by m), '{}') from unnest(v_motivos) m);
  end if;

  for r in
    select i.product_id, i.quantity, p.technique_id, p.technique_name, p.notes, p.location_code, p.colors_count,
           p.width_cm, p.height_cm, round(coalesce(p.total_cost, 0), 2) as total
      from public.quote_items i
      join public.quote_item_personalizations p on p.quote_item_id = i.id
     where i.quote_id = p_quote_id and i.product_id is not null
  loop
    if r.total <= 0 then
      v_motivos := v_motivos || 'gravacao_sem_custo'::text;
      continue;
    end if;
    select a.id into v_area from public.print_area_techniques a
     where a.id = r.technique_id and a.product_id = r.product_id and a.is_active;
    if v_area is null then
      -- sem a area: o codigo da tabela na observacao ou o nome da tecnica, como na conferencia da tela
      select t.codigo_tabela into v_codigo from public.tabela_preco_gravacao_oficial t
       where t.codigo_tabela <> '' and (coalesce(r.notes, '') like '%' || t.codigo_tabela || '%' or t.nome = r.technique_name)
       order by (coalesce(r.notes, '') like '%' || t.codigo_tabela || '%') desc, length(t.codigo_tabela) desc, t.codigo_tabela
       limit 1;
      select a.id into v_area
        from public.print_area_techniques a
        join public.tabela_preco_gravacao_oficial t on t.id = a.tabela_preco_id
       where a.product_id = r.product_id and a.is_active and t.codigo_tabela = v_codigo
       order by (a.location_code is not distinct from nullif(r.location_code, '')) desc, a.location_order, a.id
       limit 1;
    end if;
    -- produto sem area cadastrada: a tela avisa e o vendedor segue, desde que cobre ao menos o piso da tabela
    if v_area is null and not exists (
      select 1 from public.print_area_techniques a where a.product_id = r.product_id and a.is_active) then
      if r.total < round(public.fn_menor_preco_de_gravacao(r.technique_name, r.notes) * r.quantity, 2) then
        v_motivos := v_motivos || 'gravacao_abaixo_da_tabela'::text;
      end if;
      continue;
    end if;
    -- a area e de uma tecnica e o nome escrito e o de outra da tabela
    if exists (
      select 1 from public.print_area_techniques a
        join public.tabela_preco_gravacao_oficial t on t.id = a.tabela_preco_id
        join public.tabela_preco_gravacao_oficial o on o.id <> t.id
         and public.fn_texto_sem_enfeite(o.nome) = public.fn_texto_sem_enfeite(r.technique_name)
       where a.id = v_area and public.fn_texto_sem_enfeite(t.nome) <> public.fn_texto_sem_enfeite(r.technique_name)) then
      v_motivos := v_motivos || 'gravacao_fora_da_tabela'::text;
      continue;
    end if;
    v_preco := case when v_area is not null then
      public.fn_get_customization_price(v_area, r.quantity, coalesce(r.colors_count, 1), r.width_cm, r.height_cm) end;
    if v_preco is null or (v_preco ->> 'success')::boolean is not true
       or round((v_preco ->> 'total_cobrado')::numeric, 2) <> r.total then
      v_motivos := v_motivos || 'gravacao_fora_da_tabela'::text;
    end if;
  end loop;
  return (select coalesce(array_agg(distinct m order by m), '{}') from unnest(v_motivos) m);
end;
$function$;

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  -- json inteiro: texto digitado num campo nao se passa por outro campo
  SELECT encode(extensions.digest(jsonb_build_object(
    'orcamento', (SELECT jsonb_build_array(q.client_id, q.client_name,
                         coalesce(q.subtotal, 0), coalesce(q.discount_percent, 0), coalesce(q.discount_amount, 0),
                         coalesce(q.negotiation_markup_percent, 0), coalesce(q.total, 0))
                    FROM public.quotes q WHERE q.id = _quote_id),
    'itens', (SELECT jsonb_agg(x.j ORDER BY x.j::text) FROM (
                SELECT jsonb_build_array(qi.product_id, qi.product_variant_id, qi.product_name, coalesce(qi.product_sku, ''),
                         qi.quantity, qi.unit_price, coalesce(qi.subtotal, 0),
                         (SELECT jsonb_agg(g.j ORDER BY g.j::text) FROM (
                            SELECT jsonb_build_array(p.technique_id, coalesce(p.technique_name, ''), p.colors_count, p.positions_count,
                                     p.width_cm, p.height_cm, p.personalized_quantity, coalesce(p.total_cost, 0)) AS j
                              FROM public.quote_item_personalizations p WHERE p.quote_item_id = qi.id) g)) AS j
                  FROM public.quote_items qi WHERE qi.quote_id = _quote_id) x)
  )::text, 'sha1'), 'hex');
$function$;

CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quote       RECORD;
  v_order_id    UUID;
  v_order_number TEXT;
  v_item        RECORD;
  v_new_item_id UUID;
  v_actor_id    UUID;
BEGIN
  -- ── 0. Auth check explícito (além do RLS implícito via SELECT abaixo) ────
  -- Em contexto service_role (automações internas) a checagem é dispensada.
  IF current_setting('request.jwt.claim.role', true) <> 'service_role' AND auth.uid() IS NOT NULL THEN
    IF auth.uid() <> p_seller_id AND NOT public.is_coord_or_above(auth.uid()) THEN
      RAISE EXCEPTION
        'Sem permissão: apenas o vendedor responsável ou um coordenador pode converter este orçamento'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- ── 1. Carrega o orçamento (RLS aplicado — SECURITY INVOKER) ─────────────
  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado'; END IF;
  IF v_quote.status != 'approved' THEN
    RAISE EXCEPTION 'Apenas orçamentos aprovados podem ser convertidos';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orders WHERE quote_id = p_quote_id) THEN
    RAISE EXCEPTION 'Este orçamento já foi convertido em pedido';
  END IF;

  -- ── 2. Cria o pedido ──────────────────────────────────────────────────────
  INSERT INTO public.orders (
    seller_id, organization_id, quote_id, client_id, client_name, client_email,
    client_phone, client_company, subtotal, discount_amount, shipping_cost,
    shipping_type, total, payment_terms, delivery_time, notes, internal_notes,
    status, fulfillment_status
  ) VALUES (
    p_seller_id,
    COALESCE(p_organization_id, v_quote.organization_id),
    p_quote_id,
    v_quote.client_id, v_quote.client_name, v_quote.client_email,
    v_quote.client_phone, v_quote.client_company,
    v_quote.subtotal, v_quote.discount_amount, v_quote.shipping_cost,
    v_quote.shipping_type, v_quote.total, v_quote.payment_terms,
    v_quote.delivery_time, v_quote.notes, v_quote.internal_notes,
    'confirmed', 'pending'
  ) RETURNING id, order_number INTO v_order_id, v_order_number;

  -- ── 3. Copia itens ────────────────────────────────────────────────────────
  FOR v_item IN SELECT * FROM public.quote_items WHERE quote_id = p_quote_id LOOP
    INSERT INTO public.order_items (
      order_id, quote_item_id, product_id, product_sku, product_name,
      product_image_url, quantity, unit_price, subtotal,
      discount_amount, personalization_cost
    ) VALUES (
      v_order_id, v_item.id, v_item.product_id, v_item.product_sku, v_item.product_name,
      v_item.product_image_url, v_item.quantity, v_item.unit_price, v_item.subtotal,
      COALESCE(v_item.discount_amount, 0), COALESCE(v_item.personalization_cost, 0)
    ) RETURNING id INTO v_new_item_id;
  END LOOP;

  -- ── 4. Atualiza status do orçamento ───────────────────────────────────────
  UPDATE public.quotes
  SET    status = 'converted',
         converted_to_order_id = v_order_id,
         converted_at = now()
  WHERE  id = p_quote_id;

  -- ── 5. Audit trail ────────────────────────────────────────────────────────
  v_actor_id := COALESCE(auth.uid(), p_seller_id);
  IF v_actor_id IS NOT NULL THEN
    INSERT INTO public.quote_history (quote_id, user_id, action, description, metadata)
    VALUES (
      p_quote_id,
      v_actor_id,
      'converted',
      format('Orçamento %s convertido em pedido %s',
             v_quote.quote_number, v_order_number),
      jsonb_build_object(
        'order_id',     v_order_id,
        'order_number', v_order_number,
        'total',        v_quote.total,
        'n_items',      (SELECT count(*) FROM public.order_items WHERE order_id = v_order_id)
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'id',           v_order_id,
    'order_number', v_order_number,
    'status',       'confirmed',
    'total',        v_quote.total
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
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

        -- 6o argumento de fn_get_customization_price e p_num_pontos: contagem de
        -- PONTOS DE BORDADO (baseline 20261210160000_baseline_schema.sql:27631;
        -- src/lib/external-db/rpc-native.ts:36 "stitch count (embroidery),
        -- default 0"), nao numero de posicoes. Passar positions_count ali fazia
        -- o servidor precificar com 1 ponto de bordado enquanto a tela
        -- precificava com 0 — src/hooks/simulation/useCustomizationPrice.ts:44-55
        -- monta o payload com p_area_id, p_quantidade, p_num_cores e, so quando
        -- > 0, p_largura_cm/p_altura_cm; nunca manda p_num_pontos. O payload do
        -- kit tambem nao carrega contagem de pontos (positions_count vale 1 por
        -- padrao: src/hooks/quotes/quoteHelpers.ts:312). Omitir o argumento usa
        -- o default 0 e faz servidor e tela calcularem o mesmo preco.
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

drop function if exists public.fn_quote_items_gravacao();
drop function if exists public.fn_gravacao_inclusa(jsonb, uuid, uuid, text, text, bigint, integer, numeric, numeric);
drop function if exists public.fn_gravacao_condicoes(uuid, uuid, integer, jsonb);
drop function if exists public.fn_gravacao_tecnica_aceita(jsonb, uuid, uuid, text, text);
drop function if exists public.fn_preco_venda_do_item(uuid, text, text, integer);
drop function if exists public.fn_gravacao_do_item(uuid, uuid, text, integer, integer, numeric, numeric);
drop function if exists public.fn_gravacao_do_fornecedor(uuid, integer);
drop function if exists public.fn_numero_do_json(jsonb);
revoke insert, update on public.engraving_supply_rules from authenticated;
revoke update on public.engraving_supply_settings from authenticated;
commit;
