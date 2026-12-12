-- Renumerada de 20261209200000 para 20261222130000 em 2026-12-12: a versao 20261209200000 ja pertence a outra
-- migration (colisao de nome que reprovava scripts/check-migration-filename-contract.mjs).
-- Conteudo inalterado, fora este cabecalho e o proprio carimbo de versao.
-- Portal publico de aprovacao de orcamento (/aprovar/:token).
--
-- Contexto: a tabela quote_approval_tokens (migration 20260522113314) e as RPCs
-- get_quote_token_public/submit_quote_response existem desde set/2026 (SEC-009), mas o
-- portal nunca foi construido: nenhuma linha foi emitida e o cliente nao tinha como ver
-- o orcamento (get_quote_token_public devolve apenas os campos do token).
--
-- Estas duas funcoes fecham o fluxo:
--   get_quote_public_portal  -> token + cabecalho do orcamento + itens (sem PII interna)
--   sign_quote_response      -> registra resposta + assinatura eletronica (MP 2.200-2/2001)

CREATE OR REPLACE FUNCTION public.get_quote_public_portal(_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $function$
  SELECT jsonb_build_object(
    'token', jsonb_build_object(
      'status',         qat.status,
      'expires_at',     qat.expires_at,
      'client_name',    qat.client_name,
      'responded_at',   qat.responded_at,
      'response',       qat.response,
      'response_notes', qat.response_notes,
      'signer_name',    qat.signer_name,
      'signed_at',      qat.signed_at
    ),
    'quote', jsonb_build_object(
      'quote_number',   q.quote_number,
      'client_name',    q.client_name,
      'status',         q.status,
      'subtotal',       q.subtotal,
      'discount_amount', q.discount_amount,
      'shipping_cost',  q.shipping_cost,
      'total',          q.total,
      'valid_until',    q.valid_until,
      'payment_terms',  q.payment_terms,
      'notes',          q.notes
    ),
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'product_name', qi.product_name,
          'product_sku',  qi.product_sku,
          'color_name',   qi.color_name,
          'size_code',    qi.size_code,
          'quantity',     qi.quantity,
          'unit_price',   qi.unit_price,
          'subtotal',     qi.subtotal,
          'has_personalization', qi.has_personalization
        )
        ORDER BY qi.sort_order NULLS LAST, qi.created_at
      )
      FROM public.quote_items qi
      WHERE qi.quote_id = q.id
    ), '[]'::jsonb)
  )
  FROM public.quote_approval_tokens qat
  JOIN public.quotes q ON q.id::text = qat.quote_id
  WHERE qat.token = _token
    -- GUARD: link expirado nao devolve dado (espelha get_quote_token_public e
    -- submit_quote_response). Token ja respondido continua legivel para o cliente
    -- conferir o comprovante.
    AND qat.status IN ('active', 'responded')
    AND (qat.expires_at IS NULL OR qat.expires_at > pg_catalog.now())
  LIMIT 1;
$function$;

COMMENT ON FUNCTION public.get_quote_public_portal(text) IS
  'Portal publico /aprovar/:token: devolve token, cabecalho e itens do orcamento. Nao expoe notas internas, seller_id nem PII do assinante.';

-- Assinatura eletronica: grava resposta + signer_name/document/hash/ip/ua.
-- Valida tudo antes de gravar e falha fechado em token invalido/expirado/ja respondido.
CREATE OR REPLACE FUNCTION public.sign_quote_response(
  _token text,
  _response text,
  _response_notes text DEFAULT NULL,
  _signer_name text DEFAULT NULL,
  _signer_document text DEFAULT NULL,
  _signature_hash text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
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
$function$;

COMMENT ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) IS
  'Assinatura eletronica do cliente no portal /aprovar/:token: grava resposta, signer_name/document/hash, IP/UA e espelha approved_at na cotacao.';

-- Primeira visualizacao: alimenta quote_approval_tokens.viewed_at (fonte do funil
-- "Visualizado" em src/hooks/quotes/useQuoteViewedMap.ts, que hoje nunca recebe dado
-- porque nenhuma RPC/trigger gravava a coluna) e o contador em quotes.
CREATE OR REPLACE FUNCTION public.mark_quote_token_viewed(_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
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
$function$;

COMMENT ON FUNCTION public.mark_quote_token_viewed(text) IS
  'Registra a primeira abertura do link publico de aprovacao (quote_approval_tokens.viewed_at + quotes.view_count).';

-- Grants: portal acessado por link, sem sessao. REVOKE de PUBLIC antes do GRANT nomeado
-- (padrao do repo, ver 20260916200000 e 20260626142308).
REVOKE ALL ON FUNCTION public.get_quote_public_portal(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_quote_token_viewed(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quote_public_portal(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_quote_token_viewed(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sign_quote_response(text, text, text, text, text, text) TO anon, authenticated, service_role;