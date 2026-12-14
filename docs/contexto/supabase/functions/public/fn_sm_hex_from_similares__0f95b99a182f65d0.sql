CREATE OR REPLACE FUNCTION public.fn_sm_hex_from_similares(p_similares text, p_ref text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT split_part(item, '|', 2)
  FROM unnest(string_to_array(COALESCE(p_similares, ''), ';')) AS item
  WHERE split_part(item, '|', 1) = p_ref
    AND split_part(item, '|', 2) ~* '^#[0-9a-f]{6}$'
  LIMIT 1;
$function$
