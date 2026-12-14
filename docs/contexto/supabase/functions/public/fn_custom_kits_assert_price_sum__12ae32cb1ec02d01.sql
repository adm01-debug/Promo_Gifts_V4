CREATE OR REPLACE FUNCTION public.fn_custom_kits_assert_price_sum()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  _expected numeric(14,2);
  _total    numeric(14,2);
BEGIN
  IF NEW.total_price IS NULL THEN
    RETURN NEW;
  END IF;

  _total := round(NEW.total_price, 2);
  _expected := round(
    COALESCE(NEW.box_price, 0)
    + COALESCE(NEW.items_price, 0)
    + COALESCE(NEW.personalization_price, 0),
    2
  );

  IF _expected <> _total THEN
    RAISE EXCEPTION
      'custom_kits: total_price (%) nao corresponde a soma box_price + items_price + personalization_price (%)',
      _total, _expected
      USING ERRCODE = '22023',
            HINT = 'Recalcule o total no servidor ou envie as parcelas coerentes.';
  END IF;

  RETURN NEW;
END;
$function$
