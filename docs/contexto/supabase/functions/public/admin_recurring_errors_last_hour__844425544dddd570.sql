CREATE OR REPLACE FUNCTION public.admin_recurring_errors_last_hour(_min_occurrences integer DEFAULT 100)
 RETURNS TABLE(source text, message text, occurrences bigint, first_seen timestamp with time zone, last_seen timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden: requer papel admin' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT d.source, d.message, d.occurrences, d.first_seen, d.last_seen
  FROM public.fn_detect_recurring_errors_last_hour(GREATEST(COALESCE(_min_occurrences, 100), 1)) AS d;
END;
$function$
