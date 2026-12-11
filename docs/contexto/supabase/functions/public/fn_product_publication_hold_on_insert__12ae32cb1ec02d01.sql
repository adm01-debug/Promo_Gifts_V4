CREATE OR REPLACE FUNCTION public.fn_product_publication_hold_on_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_missing text[];
BEGIN
  -- Autorização: só roda como gatilho de products e só para a esteira.
  IF TG_OP <> 'INSERT' OR TG_TABLE_NAME <> 'products' THEN
    RETURN NEW;
  END IF;
  IF COALESCE(current_setting('app.write_source', true), '') <> 'pipeline'
     OR NEW.is_active IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;

  v_missing := public.fn_product_publication_missing(
    NEW.id, NEW.primary_image_url, NEW.images, NEW.sale_price, NEW.cost_price);

  IF cardinality(v_missing) > 0 THEN
    INSERT INTO public.product_publication_holds (product_id, reasons)
    VALUES (NEW.id, v_missing)
    ON CONFLICT (product_id) DO NOTHING;
    NEW.is_active := false;
  END IF;

  RETURN NEW;
END;
$function$
