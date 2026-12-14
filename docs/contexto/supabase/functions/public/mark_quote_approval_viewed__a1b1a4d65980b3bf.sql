CREATE OR REPLACE FUNCTION public.mark_quote_approval_viewed(_token text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.quote_approval_tokens
     SET viewed_at = now(), updated_at = now()
   WHERE token = _token
     AND viewed_at IS NULL;
  RETURN FOUND;
END;
$function$
