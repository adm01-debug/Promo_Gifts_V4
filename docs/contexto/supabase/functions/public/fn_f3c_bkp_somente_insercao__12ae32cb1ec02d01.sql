CREATE OR REPLACE FUNCTION public.fn_f3c_bkp_somente_insercao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION '_bkp_f3c_locked_fields é só de inserção: % recusado', TG_OP USING ERRCODE = '42501';
END;
$function$
