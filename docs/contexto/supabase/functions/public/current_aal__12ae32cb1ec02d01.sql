CREATE OR REPLACE FUNCTION public.current_aal()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(nullif(auth.jwt() ->> 'aal', ''), 'aal1');
$function$
