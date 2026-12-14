CREATE OR REPLACE FUNCTION public.fn_promo_code_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION '% é só-inclusão: % recusado', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'P0001';
END;
$function$
