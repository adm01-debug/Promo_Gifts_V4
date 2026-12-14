CREATE OR REPLACE FUNCTION public.get_quote_approval_summary(_token text)
 RETURNS TABLE(quote_number text, client_name text, total numeric, quote_valid_until date, status text, response text, response_notes text, responded_at timestamp with time zone, expires_at timestamp with time zone, seller_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    q.quote_number::text,
    COALESCE(t.client_name, q.client_name, q.client_company),
    q.total::numeric,
    q.valid_until,
    t.status,
    t.response,
    t.response_notes,
    t.responded_at,
    t.expires_at,
    p.full_name
  FROM public.quote_approval_tokens t
  LEFT JOIN public.quotes q ON q.id::text = t.quote_id
  LEFT JOIN public.profiles p ON p.user_id = t.seller_id
  WHERE t.token = _token
  LIMIT 1;
$function$
