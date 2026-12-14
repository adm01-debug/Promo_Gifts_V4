CREATE OR REPLACE FUNCTION public.fn_r1_formata_codigo(p_family text, p_seq integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_family || '-' || repeat('0', greatest(4 - length(p_seq::text), 0)) || p_seq::text;
$function$
