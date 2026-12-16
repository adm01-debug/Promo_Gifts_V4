CREATE OR REPLACE FUNCTION public.fn_is_bulk_import_mode()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT COALESCE(
        NULLIF(current_setting('app.bulk_import_mode', true), '')::boolean,
        false
    );
$function$
