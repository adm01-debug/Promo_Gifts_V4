CREATE OR REPLACE FUNCTION public.fn_quote_items_assert_moq()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_min_qty integer;
BEGIN
  -- Componente de kit: já validado na quantidade total da linha por
  -- create_kit_quote_transactional, com a mesma fonte (vw_products_min_quantity).
  IF NEW.kit_group_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Item manual/sem produto de catálogo: nada a validar.
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT v.effective_min_quantity INTO v_min_qty
  FROM public.vw_products_min_quantity v
  WHERE v.id = NEW.product_id;

  IF COALESCE(v_min_qty, 1) > 1 AND NEW.quantity < v_min_qty THEN
    RAISE EXCEPTION
      'Quantidade % abaixo da quantidade mínima de venda (%) para este produto.',
      NEW.quantity, v_min_qty
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$
