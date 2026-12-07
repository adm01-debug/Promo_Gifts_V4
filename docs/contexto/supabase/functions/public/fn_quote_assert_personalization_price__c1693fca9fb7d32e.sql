CREATE OR REPLACE FUNCTION public.fn_quote_assert_personalization_price(_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _item       jsonb;
  _pers       jsonb;
  _product_id uuid;
  _qty_item   integer;
  _qty_pers   integer;
  _area_id    uuid;
  _codigo     text;
  _resp       jsonb;
  _esperado   numeric;
  _enviado    numeric;
  _qtd_calc   integer;
BEGIN
  FOR _item IN
    SELECT value FROM jsonb_array_elements(coalesce(_items, '[]'::jsonb))
  LOOP
    _product_id := nullif(_item->>'product_id', '')::uuid;
    _qty_item   := nullif(_item->>'quantity', '')::integer;

    IF _product_id IS NULL OR jsonb_typeof(_item->'personalizations') <> 'array' THEN
      CONTINUE;
    END IF;

    FOR _pers IN SELECT value FROM jsonb_array_elements(_item->'personalizations') LOOP
      _esperado := round(coalesce((_pers->>'total_cost')::numeric, 0), 2);
      IF _esperado <= 0 THEN
        CONTINUE;
      END IF;

      -- Localiza a tabela oficial. O front grava em notes "<local> — <CODIGO> | ..."
      -- (PersonalizationItem -> notes em QuoteProductCustomization.tsx).
      SELECT t.codigo_tabela
      INTO _codigo
      FROM public.tabela_preco_gravacao_oficial t
      WHERE t.codigo_tabela IS NOT NULL
        AND t.codigo_tabela <> ''
        AND coalesce(_pers->>'notes', '') LIKE '%' || t.codigo_tabela || '%'
      ORDER BY length(t.codigo_tabela) DESC, t.codigo_tabela
      LIMIT 1;

      IF _codigo IS NULL THEN
        -- Sem codigo legivel em notes: casa pelo nome da tabela da tecnica.
        SELECT t.codigo_tabela
        INTO _codigo
        FROM public.tabela_preco_gravacao_oficial t
        WHERE t.nome = _pers->>'technique_name'
        LIMIT 1;
      END IF;

      IF _codigo IS NULL THEN
        CONTINUE;
      END IF;

      SELECT pat.id
      INTO _area_id
      FROM public.print_area_techniques pat
      JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
      WHERE pat.product_id = _product_id
        AND pat.is_active
        AND t.codigo_tabela = _codigo
      ORDER BY (pat.location_code IS NOT DISTINCT FROM nullif(_pers->>'location_code', '')) DESC,
               pat.location_order, pat.id
      LIMIT 1;

      IF _area_id IS NULL THEN
        CONTINUE;
      END IF;

      _qty_pers := coalesce(nullif(_pers->>'personalized_quantity', '')::integer, _qty_item, 1);

      _resp := public.fn_get_customization_price(
        _area_id,
        _qty_pers,
        coalesce((_pers->>'colors_count')::integer, 1),
        nullif(_pers->>'width_cm', '')::numeric,
        nullif(_pers->>'height_cm', '')::numeric
      );

      IF coalesce((_resp->>'success')::boolean, false) IS NOT TRUE THEN
        RAISE EXCEPTION 'Gravacao "%" nao pode ser precificada pelo servidor: %.',
          coalesce(_pers->>'technique_name', _codigo),
          coalesce(_resp->>'error', 'erro desconhecido')
          USING ERRCODE = '23514';
      END IF;

      _qtd_calc := nullif(_resp->>'quantidade', '')::integer;

      -- Personalized quantity diferente da quantidade do item: recalcula pela
      -- quantidade do item, que e a que entra no subtotal.
      IF _qtd_calc IS DISTINCT FROM coalesce(_qty_item, _qtd_calc) THEN
        _resp := public.fn_get_customization_price(
          _area_id,
          _qty_item,
          coalesce((_pers->>'colors_count')::integer, 1),
          nullif(_pers->>'width_cm', '')::numeric,
          nullif(_pers->>'height_cm', '')::numeric
        );

        IF coalesce((_resp->>'success')::boolean, false) IS NOT TRUE THEN
          RAISE EXCEPTION 'Gravacao "%" nao pode ser precificada pelo servidor: %.',
            coalesce(_pers->>'technique_name', _codigo),
            coalesce(_resp->>'error', 'erro desconhecido')
            USING ERRCODE = '23514';
        END IF;
      END IF;

      _enviado := round(coalesce((_resp->>'total_cobrado')::numeric, 0), 2);

      IF _enviado <> _esperado THEN
        RAISE EXCEPTION 'Preco da gravacao "%" nao corresponde a tabela oficial (enviado %, tabela %). Recalcule antes de salvar o orcamento.',
          coalesce(_pers->>'technique_name', _codigo), _esperado, _enviado
          USING ERRCODE = '23514',
                HINT = 'Use fn_get_customization_price com area, quantidade, cores e dimensoes.';
      END IF;
    END LOOP;
  END LOOP;
END;
$function$
