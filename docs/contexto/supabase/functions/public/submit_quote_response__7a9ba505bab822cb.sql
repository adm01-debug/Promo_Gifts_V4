CREATE OR REPLACE FUNCTION public.submit_quote_response(_token text, _response text, _response_notes text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- Notificacao do vendedor: ja e feita pelo gatilho
  -- trg_notify_quote_client_response (20260522113314), que dispara no UPDATE do
  -- token logo acima. Inserir aqui de novo entregaria a mesma resposta duas
  -- vezes na tela do vendedor.

  RETURN true;
END;
$function$
