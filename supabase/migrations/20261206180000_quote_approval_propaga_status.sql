-- O fluxo publico de aprovacao gravava a resposta do cliente em quote_approval_tokens
-- mas deixava o orcamento em 'sent' para sempre: o vendedor via "aguardando o cliente"
-- e o Promo Champions nunca sabia que a proposta tinha sido aceita.
-- Aqui a resposta do cliente passa a refletir no orcamento:
--   approved  -> quotes.status = 'approved'      (transicao valida, ver src/lib/quote-status-config.ts)
--   rejected  -> quotes.status = 'rejected'      (+ client_response_notes)
-- e o vendedor recebe notificacao com link direto para o orcamento.

CREATE OR REPLACE FUNCTION public.submit_quote_response(
  _token text,
  _response text,
  _response_notes text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  _row public.quote_approval_tokens;
  _from_status text;
  _to_status text;
BEGIN
  IF _response NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid response value';
  END IF;

  UPDATE public.quote_approval_tokens
     SET response = _response,
         response_notes = _response_notes,
         responded_at = now(),
         status = 'responded',
         updated_at = now()
   WHERE token = _token
     AND status = 'active'
     AND (expires_at IS NULL OR expires_at > now())
     AND responded_at IS NULL
  RETURNING * INTO _row;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  _to_status := CASE WHEN _response = 'approved' THEN 'approved' ELSE 'rejected' END;

  SELECT status INTO _from_status
    FROM public.quotes
   WHERE id::text = _row.quote_id
   FOR UPDATE;

  -- So move o orcamento em estados em que a resposta do cliente faz sentido.
  -- approved e' commitado: nunca volta para sent (regra do quote-status-config).
  IF _from_status IS NOT NULL
     AND _from_status IN ('draft', 'pending', 'sent', 'viewed') THEN
    UPDATE public.quotes
       SET status = _to_status,
           client_response = _response,
           client_response_at = now(),
           client_response_notes = COALESCE(_response_notes, client_response_notes),
           updated_at = now()
     WHERE id::text = _row.quote_id;
  ELSE
    UPDATE public.quotes
       SET client_response = _response,
           client_response_at = now(),
           client_response_notes = COALESCE(_response_notes, client_response_notes)
     WHERE id::text = _row.quote_id;
  END IF;

  INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url)
  VALUES (
    _row.seller_id,
    CASE WHEN _response = 'approved' THEN 'Cliente aprovou o orçamento' ELSE 'Cliente recusou o orçamento' END,
    COALESCE(_row.client_name, 'O cliente') || ' respondeu ao orçamento: ' || _to_status
      || COALESCE(' — ' || NULLIF(_response_notes, ''), ''),
    CASE WHEN _response = 'approved' THEN 'success' ELSE 'warning' END,
    'quotes',
    '/orcamentos/' || _row.quote_id
  );

  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_quote_response(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_quote_response(text, text, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.submit_quote_response(text, text, text) TO anon;
COMMENT ON FUNCTION public.submit_quote_response(text, text, text)
  IS 'Resposta do cliente ao link publico: grava o token, move o orcamento para approved/rejected e notifica o vendedor.';
