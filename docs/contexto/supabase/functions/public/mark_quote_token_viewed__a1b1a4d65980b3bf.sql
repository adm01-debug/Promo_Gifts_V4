CREATE OR REPLACE FUNCTION public.mark_quote_token_viewed(_token text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quote_id text;
BEGIN
  UPDATE public.quote_approval_tokens
  SET viewed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  WHERE token = _token
    AND viewed_at IS NULL
    AND status IN ('active', 'responded')
    AND (expires_at IS NULL OR expires_at > pg_catalog.now())
  RETURNING quote_id INTO v_quote_id;

  IF v_quote_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.quotes q
  SET viewed_at  = coalesce(q.viewed_at, pg_catalog.now()),
      view_count = coalesce(q.view_count, 0) + 1,
      status     = CASE
                     WHEN q.status = 'sent'
                          AND (q.valid_until IS NULL OR q.valid_until >= pg_catalog.current_date)
                       THEN 'viewed'
                     ELSE q.status
                   END,
      updated_at = pg_catalog.now()
  WHERE q.id::text = v_quote_id;
END;
$function$
