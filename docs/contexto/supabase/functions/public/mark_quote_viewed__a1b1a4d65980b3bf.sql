CREATE OR REPLACE FUNCTION public.mark_quote_viewed(_token text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _token IS NULL OR pg_catalog.length(_token) < 8 THEN
    RETURN false;
  END IF;

  UPDATE public.quote_approval_tokens
     SET viewed_at  = pg_catalog.now(),
         updated_at = pg_catalog.now()
   WHERE token = _token
     AND viewed_at IS NULL
     AND (expires_at IS NULL OR expires_at > pg_catalog.now());

  RETURN FOUND;
END;
$function$
