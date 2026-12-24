-- Aprovacao de orcamento pelo cliente: emissor do token, resumo publico e registro de visualizacao.
-- O backend (submit_quote_response + notificacao ao vendedor) ja existia desde 2026-05 mas nunca
-- era emitido: nenhuma parte do sistema criava o token, entao o fluxo morria antes de comecar.

-- 1) Emissor: o vendedor gera o link publico do orcamento. Reaproveita o token ativo ja emitido
--    para o mesmo orcamento (reenvio do link nao invalida o que o cliente ja recebeu).
CREATE OR REPLACE FUNCTION public.create_quote_approval_link(
  _quote_id uuid,
  _client_name text DEFAULT NULL,
  _client_email text DEFAULT NULL,
  _validity_days integer DEFAULT 30
)
RETURNS TABLE (token text, expires_at timestamptz, reused boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
$$;
REVOKE ALL ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) TO authenticated;
COMMENT ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer)
  IS 'Emite (ou reaproveita) o token publico de aprovacao do orcamento. Somente vendedor dono ou gestao.';

-- 2) Resumo publico: tudo o que a pagina /aprovacao/:token precisa mostrar, sem abrir a tabela
--    quote_approval_tokens para o anon e sem expor custo/margem.
CREATE OR REPLACE FUNCTION public.get_quote_approval_summary(_token text)
RETURNS TABLE (
  quote_number text,
  client_name text,
  total numeric,
  quote_valid_until date,
  status text,
  response text,
  response_notes text,
  responded_at timestamptz,
  expires_at timestamptz,
  seller_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
$$;
REVOKE ALL ON FUNCTION public.get_quote_approval_summary(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_quote_approval_summary(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_quote_approval_summary(text) TO anon, authenticated;
COMMENT ON FUNCTION public.get_quote_approval_summary(text)
  IS 'Resumo do orcamento para a pagina publica de aprovacao. Sem custo nem margem interna.';

-- 3) Registro de visualizacao: permite ao vendedor saber que o cliente abriu o link.
CREATE OR REPLACE FUNCTION public.mark_quote_approval_viewed(_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE public.quote_approval_tokens
     SET viewed_at = now(), updated_at = now()
   WHERE token = _token
     AND viewed_at IS NULL;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_quote_approval_viewed(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_quote_approval_viewed(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.mark_quote_approval_viewed(text) TO anon, authenticated;
COMMENT ON FUNCTION public.mark_quote_approval_viewed(text)
  IS 'Marca o primeiro acesso do cliente ao link publico de aprovacao.';