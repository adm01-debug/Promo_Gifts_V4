CREATE OR REPLACE FUNCTION public.fn_r1_resolve_family(p_product_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.fn_r1_exige_acesso(false);
  RETURN (SELECT pf.family_code FROM public.v_r1_produto_familia pf WHERE pf.product_id = p_product_id);
END;
$function$
