CREATE OR REPLACE FUNCTION public.fn_product_edit_audit_somente_insercao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'product_edit_audit é só de inserção: % recusado', TG_OP USING ERRCODE = '42501';
END;
$function$
