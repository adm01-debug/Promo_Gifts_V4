CREATE OR REPLACE FUNCTION public.fn_f3c_depara_categoria_segura(p_pad produtos_padronizacao)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_raw jsonb;
BEGIN
  IF p_pad.raw_id IS NOT NULL THEN
    SELECT spr.raw_data INTO v_raw FROM public.supplier_products_raw spr WHERE spr.id = p_pad.raw_id;
  END IF;
  RETURN public.fn_depara_categoria(p_pad.supplier_id, v_raw, to_jsonb(p_pad));
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$function$
