CREATE OR REPLACE FUNCTION public.create_quote_approval_link(_quote_id uuid, _client_name text DEFAULT NULL::text, _client_email text DEFAULT NULL::text, _validity_days integer DEFAULT 30)
 RETURNS TABLE(token text, expires_at timestamp with time zone, reused boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _seller uuid := auth.uid();
  _quote public.quotes;
  _token public.quote_approval_tokens;
BEGIN
  IF _seller IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _quote FROM public.quotes WHERE id = _quote_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'quote_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    _quote.created_by = _seller
    OR _quote.assigned_to = _seller
    OR public.has_role(_seller, 'admin'::public.app_role)
    OR public.has_role(_seller, 'manager'::public.app_role)
    OR public.has_role(_seller, 'supervisor'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _token
    FROM public.quote_approval_tokens t
   WHERE t.quote_id = _quote_id::text
     AND t.status = 'active'
     AND t.responded_at IS NULL
     AND (t.expires_at IS NULL OR t.expires_at > now())
   ORDER BY t.created_at DESC
   LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT _token.token, _token.expires_at, true;
    RETURN;
  END IF;

  INSERT INTO public.quote_approval_tokens AS qat (quote_id, seller_id, client_name, client_email, expires_at)
  VALUES (
    _quote_id::text,
    _seller,
    COALESCE(_client_name, _quote.client_name, _quote.client_company),
    _client_email,
    now() + make_interval(days => GREATEST(COALESCE(_validity_days, 30), 1))
  )
  RETURNING * INTO _token;

  RETURN QUERY SELECT _token.token, _token.expires_at, false;
END;
$function$
