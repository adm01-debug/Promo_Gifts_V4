CREATE OR REPLACE FUNCTION public.trg_product_print_attributes_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW.corpo_cilindrico IS DISTINCT FROM OLD.corpo_cilindrico
     OR NEW.preparado_sublimacao IS DISTINCT FROM OLD.preparado_sublimacao
     OR NEW.parede IS DISTINCT FROM OLD.parede THEN
    PERFORM public.fn_product_print_attributes_sync(NEW.product_id);
  END IF;
  RETURN NEW;
END $function$
