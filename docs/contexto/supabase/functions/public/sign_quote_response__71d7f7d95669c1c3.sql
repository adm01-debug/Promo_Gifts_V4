CREATE OR REPLACE FUNCTION public.sign_quote_response(_token text, _response text, _response_notes text DEFAULT NULL::text, _signer_name text DEFAULT NULL::text, _signer_document text DEFAULT NULL::text, _signature_hash text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_headers jsonb := '{}'::jsonb;
  v_quote_id text;
  v_signer_ip text;
  v_signer_ua text;
BEGIN
  IF _response IS NULL OR _response NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid response value';
  END IF;

  IF _response = 'approved' THEN
    IF coalesce(length(btrim(_signer_name)), 0) < 3 THEN
      RAISE EXCEPTION 'Signer name required';
    END IF;
    IF coalesce(length(btrim(_signer_document)), 0) < 11 THEN
      RAISE EXCEPTION 'Signer document required';
    END IF;
    IF coalesce(length(btrim(_signature_hash)), 0) < 32 THEN
      RAISE EXCEPTION 'Signature hash required';
    END IF;
  END IF;

  -- PostgREST expoe os headers da request em request.headers; fora dele (psql, cron)
  -- a configuracao nao existe e o bloco cai no catch.
  BEGIN
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  EXCEPTION WHEN others THEN
    v_headers := '{}'::jsonb;
  END;

  v_signer_ip := nullif(btrim(coalesce(v_headers ->> 'x-forwarded-for', '')), '');
  v_signer_ua := nullif(btrim(coalesce(v_headers ->> 'user-agent', '')), '');

  UPDATE public.quote_approval_tokens
  SET response         = _response,
      response_notes   = nullif(btrim(coalesce(_response_notes, '')), ''),
      responded_at     = pg_catalog.now(),
      status           = 'responded',
      updated_at       = pg_catalog.now(),
      signer_name      = nullif(btrim(coalesce(_signer_name, '')), ''),
      signer_document  = nullif(btrim(coalesce(_signer_document, '')), ''),
      signature_hash   = nullif(btrim(coalesce(_signature_hash, '')), ''),
      signer_ip        = v_signer_ip,
      signer_user_agent = v_signer_ua,
      signed_at        = pg_catalog.now()
  WHERE token = _token
    AND status = 'active'
    AND (expires_at IS NULL OR expires_at > pg_catalog.now())
    AND responded_at IS NULL
  RETURNING quote_id INTO v_quote_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Espelha o resultado no orcamento (campos de negocio ja existentes em quotes).
  -- GUARD: valid_until_not_expired_for_active impede status approved/viewed com
  -- valid_until no passado; nesse caso o orcamento mantem o status e so registra
  -- a resposta.
  UPDATE public.quotes q
  SET approved_at            = CASE WHEN _response = 'approved' THEN pg_catalog.now() ELSE q.approved_at END,
      approved_by_client_name = CASE WHEN _response = 'approved'
                                     THEN nullif(btrim(coalesce(_signer_name, '')), '')
                                     ELSE q.approved_by_client_name END,
      client_feedback        = nullif(btrim(coalesce(_response_notes, '')), ''),
      status                 = CASE
                                 WHEN _response = 'approved'
                                      AND (q.valid_until IS NULL OR q.valid_until >= pg_catalog.current_date)
                                      AND q.status NOT IN ('converted', 'cancelled', 'rejected')
                                   THEN 'approved'
                                 WHEN _response = 'rejected'
                                      AND q.status NOT IN ('converted', 'cancelled')
                                   THEN 'rejected'
                                 ELSE q.status
                               END,
      updated_at             = pg_catalog.now()
  WHERE q.id::text = v_quote_id;

  RETURN true;
END;
$function$
