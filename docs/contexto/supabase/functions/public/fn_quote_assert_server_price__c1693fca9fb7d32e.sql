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
$function$
