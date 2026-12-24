-- Renumerada de 20261207120000 para 20261222140000 em 2026-12-12: a versao 20261207120000 ja pertence a outra
-- migration (colisao de nome que reprovava scripts/check-migration-filename-contract.mjs).
-- Conteudo inalterado, fora este cabecalho e o proprio carimbo de versao.
-- Portal público de aprovação de orçamento (N02).
--
-- Contexto: a infraestrutura já existia mas nunca chegou ao cliente —
--   • quote_approval_tokens (tabela + RLS + triggers de token/notificação)
--   • get_quote_token_public(_token)  → metadados do token, anon-safe
--   • submit_quote_response(...)      → aprovar/rejeitar, anon
-- Faltavam duas pontas:
--   1) leitura pública do CONTEÚDO do orçamento (itens, totais, validade);
--   2) registro da assinatura eletrônica do cliente.
-- Nenhuma UI consumia nada disso (QuoteSignaturePad.tsx estava órfão).
--
-- Segurança: as duas funções são SECURITY DEFINER com search_path fixo (sem
-- pg_temp, conforme SEC-007), só aceitam o token exato, só respondem a token
-- ativo e não expirado, e devolvem um recorte sem PII de vendedor.

-- Rollback: esta migration nao tem arquivo de rollback proprio. Antes da renumeracao o cabecalho
-- apontava para supabase/rollbacks/20261207120000_rollback.sql, que na verdade reverte o OUTRO
-- arquivo da colisao (20261207120000_backfill_supplier_external_id_recorrente.sql). O inverso
-- desta migration e DROP FUNCTION das tres funcoes que ela cria.

-- ── 1. Leitura pública do orçamento ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_quote_public_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public'
AS $$
DECLARE
  _t public.quote_approval_tokens;
  _q public.quotes;
BEGIN
  SELECT * INTO _t
  FROM public.quote_approval_tokens qat
  WHERE qat.token = _token
    AND (qat.expires_at IS NULL OR qat.expires_at > pg_catalog.now())
  LIMIT 1;

  -- Token inexistente/expirado devolve NULL (o front trata como link inválido).
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO _q FROM public.quotes WHERE quotes.id::text = _t.quote_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'token', jsonb_build_object(
      'status',       _t.status,
      'expires_at',   _t.expires_at,
      'client_name',  _t.client_name,
      'viewed_at',    _t.viewed_at,
      'responded_at', _t.responded_at,
      'response',     _t.response,
      'response_notes', _t.response_notes,
      'signer_name',  _t.signer_name,
      'signed_at',    _t.signed_at
    ),
    'quote', jsonb_build_object(
      'id',            _q.id,
      'quote_number',  _q.quote_number,
      'client_name',   _q.client_name,
      'status',        _q.status,
      'subtotal',      _q.subtotal,
      'discount_percentage', _q.discount_percentage,
      'discount_amount', _q.discount_amount,
      'shipping_cost', _q.shipping_cost,
      'tax_amount',    _q.tax_amount,
      'total',         _q.total,
      'valid_until',   _q.valid_until,
      'estimated_delivery_days', _q.estimated_delivery_days,
      -- internal_notes é deliberadamente omitido: nota interna não é do cliente.
      'notes',         _q.notes,
      'payment_terms', _q.payment_terms,
      'delivery_terms', _q.delivery_terms,
      'items', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id',           qi.id,
          'product_sku',  qi.product_sku,
          'product_name', qi.product_name,
          'product_image_url', qi.product_image_url,
          'quantity',     qi.quantity,
          'unit_price',   qi.unit_price,
          'discount_amount', qi.discount_amount,
          'subtotal',     qi.subtotal,
          'notes',        qi.notes,
          'has_personalization', qi.has_personalization,
          'mockup_urls',  qi.mockup_urls
        ) ORDER BY qi.display_order, qi.created_at)
        FROM public.quote_items qi WHERE qi.quote_id = _q.id
      ), '[]'::jsonb)
    )
  );
END;
$$;

COMMENT ON FUNCTION public.get_quote_public_by_token(text) IS
  'Portal público de aprovação: devolve token + conteúdo do orçamento (itens e totais) '
  'para o cliente, sem login e sem PII de vendedor (internal_notes omitido). '
  'Token inválido/expirado → NULL. SEC-007: search_path sem pg_temp.';

REVOKE EXECUTE ON FUNCTION public.get_quote_public_by_token(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_quote_public_by_token(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_quote_public_by_token(text) TO anon, service_role;

-- ── 2. Registro da assinatura eletrônica do cliente ────────────────────────
CREATE OR REPLACE FUNCTION public.sign_quote_public(
  _token text,
  _signer_name text,
  _signer_document text,
  _signature_hash text,
  _user_agent text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public'
AS $$
BEGIN
  -- Validação de entrada: assinatura sem nome/documento não tem valor probatório
  -- (MP 2.200-2/2001) e não pode gravar estado parcial.
  IF _signer_name IS NULL OR pg_catalog.btrim(_signer_name) = '' THEN
    RAISE EXCEPTION 'signer_name obrigatorio' USING ERRCODE = '22023';
  END IF;
  IF _signer_document IS NULL OR pg_catalog.length(pg_catalog.regexp_replace(_signer_document, '\D', '', 'g')) < 11 THEN
    RAISE EXCEPTION 'signer_document invalido' USING ERRCODE = '22023';
  END IF;
  IF _signature_hash IS NULL OR pg_catalog.length(_signature_hash) < 32 THEN
    RAISE EXCEPTION 'signature_hash invalido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.quote_approval_tokens
     SET signer_name      = pg_catalog.btrim(_signer_name),
         signer_document  = pg_catalog.regexp_replace(_signer_document, '\D', '', 'g'),
         signature_hash   = _signature_hash,
         signer_user_agent = _user_agent,
         signed_at        = pg_catalog.now(),
         updated_at       = pg_catalog.now()
   WHERE token = _token
     AND status = 'active'
     AND (expires_at IS NULL OR expires_at > pg_catalog.now())
     -- GUARD: assinatura é imutável. Sem o filtro, reenviar o formulário
     -- sobrescreveria a prova já registrada.
     AND signed_at IS NULL;

  RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.sign_quote_public(text, text, text, text, text) IS
  'Portal público de aprovação: grava a assinatura eletrônica do cliente '
  '(nome, documento sem máscara, hash de integridade, user-agent) no token ativo. '
  'Imutável após o primeiro registro (signed_at IS NULL no WHERE). SEC-007.';

REVOKE EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.sign_quote_public(text, text, text, text, text) TO anon, service_role;

-- ── 2b. Registro da primeira visualização do cliente ──────────────────────
-- Sem esta função o portal só LÊ viewed_at: nenhuma linha da tabela jamais
-- recebia a data, então o badge "Visualizado" e a etapa "Visualizado" do funil
-- ficavam estruturalmente em zero. Primeira visualização é imutável.
CREATE OR REPLACE FUNCTION public.mark_quote_viewed(_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_catalog', 'public'
AS $$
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
$$;

COMMENT ON FUNCTION public.mark_quote_viewed(text) IS
  'Portal público de aprovação: grava a primeira visualização (viewed_at) do cliente '
  'no token válido. Idempotente — só escreve quando viewed_at IS NULL, então a data '
  'registrada é sempre a primeira. Alimenta o badge/funil "Visualizado". SEC-007.';

REVOKE EXECUTE ON FUNCTION public.mark_quote_viewed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_quote_viewed(text) TO anon, service_role;

-- ── 3. Validação ───────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT has_function_privilege('anon', 'public.get_quote_public_by_token(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'N02: anon sem EXECUTE em get_quote_public_by_token';
  END IF;
  IF NOT has_function_privilege('anon', 'public.sign_quote_public(text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'N02: anon sem EXECUTE em sign_quote_public';
  END IF;
  IF has_function_privilege('authenticated', 'public.sign_quote_public(text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'N02: authenticated nao deveria executar sign_quote_public';
  END IF;
  IF NOT has_function_privilege('anon', 'public.mark_quote_viewed(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'N02: anon sem EXECUTE em mark_quote_viewed';
  END IF;
  RAISE NOTICE '✓ [N02] portal público de orçamento instalado.';
END;
$$;
