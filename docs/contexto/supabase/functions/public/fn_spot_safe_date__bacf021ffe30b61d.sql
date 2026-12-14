CREATE OR REPLACE FUNCTION public.fn_spot_safe_date(p_txt text)
 RETURNS date
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_txt IS NULL OR p_txt !~ '^\d{4}-\d{2}-\d{2}' THEN
    RETURN NULL;
  END IF;
  RETURN left(p_txt, 10)::date;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$function$
