CREATE OR REPLACE FUNCTION public.fn_product_data_archive_imutavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'product_data_archive é imutável: nada se apaga nem se altera'
    USING ERRCODE = '42501';
END;
$function$
