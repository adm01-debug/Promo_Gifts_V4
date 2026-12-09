-- P0 #56 da revalidacao 2026-12-05 (item "Alcada maxima de desconto cobrada so
-- no navegador"): `seller_discount_limits.approval_required_above` existia no
-- banco e era lida pelo front, mas nenhuma funcao do servidor a consultava.
-- Acima dela nem a aprovacao do coordenador libera o desconto.
--
-- Forward-only: redefine as tres funcoes que leem a alcada, sem alterar tabelas.
-- Cada corpo parte do vigente em producao (baseline 20261208120000:
-- assert_quote_discount_integrity <- 20260829121000, com o RAISE fail-closed de
-- orfao; fn_quotes_validate_discount <- 20260829111000, com o caminho
-- _decision_request_id da rejeicao pelo coordenador;
-- request_discount_approval_transactional <- 20260829123000) e so acrescenta a
-- leitura e a checagem de approval_required_above.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.quotes') IS NULL
     OR to_regclass('public.seller_discount_limits') IS NULL
     OR to_regclass('public.discount_approval_requests') IS NULL
     OR to_regprocedure('public.compute_quote_snapshot_hash(uuid)') IS NULL
     OR to_regprocedure('public.is_supervisor_or_above(uuid)') IS NULL
     OR to_regprocedure('public.assert_quote_discount_integrity(uuid)') IS NULL
     OR to_regprocedure('public.request_discount_approval_transactional(uuid,text)') IS NULL
     OR to_regprocedure('public.fn_quotes_validate_discount()') IS NULL THEN
    RAISE EXCEPTION 'Precondition failed: objetos de alcada de desconto ausentes';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'seller_discount_limits'
      AND column_name = 'approval_required_above'
  ) THEN
    RAISE EXCEPTION 'Precondition failed: seller_discount_limits.approval_required_above ausente';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.assert_quote_discount_integrity(_quote_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $function$
DECLARE
  _hard_cap numeric;
  _q public.quotes;
  _owner_id uuid;
  _max_allowed numeric;
  _snapshot text;
BEGIN
  SELECT * INTO _q FROM public.quotes WHERE id = _quote_id;
  IF NOT FOUND OR _q.status IN ('expired', 'cancelled', 'rejected', 'converted') THEN
    RETURN;
  END IF;
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_setting('app.write_source', true) = 'cron_expire'
     OR auth.uid() IS NULL THEN
    RETURN;
  END IF;

  _owner_id := COALESCE(_q.seller_id, _q.created_by);
  IF COALESCE(_q.real_discount_percent, 0) <= 0
     OR _owner_id IS NULL
     OR public.is_supervisor_or_above(_owner_id) THEN
    RETURN;
  END IF;

  SELECT max_discount_percent, approval_required_above
  INTO _max_allowed, _hard_cap
  FROM public.seller_discount_limits
  WHERE user_id = _owner_id;

  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor sem limite de desconto cadastrado.' USING ERRCODE = '23514';
  END IF;
  -- Alcada maxima (approval_required_above): acima dela nem a aprovacao do
  -- coordenador libera o desconto.
  IF _hard_cap IS NOT NULL AND _q.real_discount_percent > _hard_cap THEN
    RAISE EXCEPTION 'Desconto de % por cento acima da alcada maxima de % por cento: nem a aprovacao do coordenador libera.',
      ROUND(_q.real_discount_percent, 2), ROUND(_hard_cap, 2) USING ERRCODE = '23514';
  END IF;
  IF _q.real_discount_percent <= _max_allowed THEN
    RETURN;
  END IF;

  _snapshot := public.compute_quote_snapshot_hash(_quote_id);

  IF _q.status = 'pending_approval' THEN
    IF EXISTS (
      SELECT 1 FROM public.discount_approval_requests dar
      WHERE dar.quote_id = _quote_id AND dar.status = 'pending'
        AND dar.requested_discount_percent >= _q.real_discount_percent
        AND dar.quote_snapshot_hash = _snapshot
    ) THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'Orçamento pending_approval não possui solicitação pendente para o snapshot final.'
      USING ERRCODE = '23514';
  END IF;

  IF _q.status = 'draft' AND EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'rejected'
      AND dar.quote_snapshot_hash = _snapshot
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'approved'
      AND (dar.valid_until IS NULL OR dar.valid_until > now())
      AND dar.requested_discount_percent >= _q.real_discount_percent
      AND dar.quote_snapshot_hash = _snapshot
  ) THEN
    RETURN;
  END IF;

  RAISE EXCEPTION 'Snapshot final do orçamento não possui aprovação de desconto válida.'
    USING ERRCODE = '23514';
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_discount_approval_transactional(
  _quote_id uuid,
  _seller_notes text DEFAULT NULL
)
RETURNS public.discount_approval_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $function$
DECLARE
  _hard_cap numeric;
  _uid uuid := auth.uid();
  _responsible_id uuid;
  _q public.quotes;
  _max_allowed numeric;
  _snapshot text;
  _existing public.discount_approval_requests;
  _result public.discount_approval_requests;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _q FROM public.quotes WHERE id = _quote_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orçamento não encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF _q.seller_id IS DISTINCT FROM _uid AND _q.created_by IS DISTINCT FROM _uid THEN
    RAISE EXCEPTION 'Somente o vendedor responsável ou criador pode solicitar aprovação.'
      USING ERRCODE = '42501';
  END IF;
  IF _q.status NOT IN ('draft', 'pending', 'pending_approval') THEN
    RAISE EXCEPTION 'Status do orçamento não permite solicitar aprovação: %', _q.status
      USING ERRCODE = '23514';
  END IF;

  _responsible_id := COALESCE(_q.seller_id, _q.created_by);
  IF _responsible_id IS NULL THEN
    RAISE EXCEPTION 'Orçamento sem vendedor responsável.' USING ERRCODE = '23514';
  END IF;
  SELECT max_discount_percent, approval_required_above
  INTO _max_allowed, _hard_cap
  FROM public.seller_discount_limits WHERE user_id = _responsible_id;
  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor responsável sem limite de desconto cadastrado.'
      USING ERRCODE = '23514';
  END IF;
  -- Alcada maxima (approval_required_above): acima dela nem a aprovacao do
  -- coordenador libera o desconto.
  IF _hard_cap IS NOT NULL AND COALESCE(_q.real_discount_percent, 0) > _hard_cap THEN
    RAISE EXCEPTION 'Desconto de % por cento acima da alcada maxima de % por cento: nem a aprovacao do coordenador libera.',
      ROUND(COALESCE(_q.real_discount_percent, 0), 2), ROUND(_hard_cap, 2) USING ERRCODE = '23514';
  END IF;
  IF COALESCE(_q.real_discount_percent, 0) <= _max_allowed THEN
    RAISE EXCEPTION 'O desconto real não excede a alçada do vendedor responsável.'
      USING ERRCODE = '23514';
  END IF;

  _snapshot := public.compute_quote_snapshot_hash(_quote_id);

  SELECT * INTO _existing
  FROM public.discount_approval_requests dar
  WHERE dar.quote_id = _quote_id
    AND dar.status = 'approved'
    AND (dar.valid_until IS NULL OR dar.valid_until > now())
    AND dar.requested_discount_percent >= _q.real_discount_percent
    AND dar.quote_snapshot_hash = _snapshot
  ORDER BY dar.responded_at DESC NULLS LAST, dar.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.quotes SET status = 'pending'
    WHERE id = _quote_id AND status <> 'pending';
    _result := _existing;
  ELSE
    SELECT * INTO _existing
    FROM public.discount_approval_requests dar
    WHERE dar.quote_id = _quote_id AND dar.status = 'pending'
    ORDER BY dar.created_at DESC LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      IF _existing.quote_snapshot_hash IS DISTINCT FROM _snapshot
         OR _existing.requested_discount_percent < _q.real_discount_percent
         OR _existing.seller_id IS DISTINCT FROM _responsible_id THEN
        RAISE EXCEPTION 'Já existe solicitação pendente para outro snapshot/percentual/vendedor.'
          USING ERRCODE = '23505';
      END IF;
      UPDATE public.quotes SET status = 'pending_approval'
      WHERE id = _quote_id AND status <> 'pending_approval';
      _result := _existing;
    ELSE
      INSERT INTO public.discount_approval_requests (
        quote_id, seller_id, requested_discount_percent, max_allowed_percent,
        status, seller_notes, quote_snapshot_hash
      ) VALUES (
        _quote_id, _responsible_id, _q.real_discount_percent, _max_allowed,
        'pending', NULLIF(btrim(_seller_notes), ''), _snapshot
      ) RETURNING * INTO _result;

      UPDATE public.quotes SET status = 'pending_approval' WHERE id = _quote_id;

      INSERT INTO public.quote_history (
        quote_id, user_id, action, description, field_changed, new_value, metadata
      ) VALUES (
        _quote_id, _uid, 'discount_approval_requested',
        format('Solicitação de desconto real %s%% (limite %s%%)',
          _q.real_discount_percent, _max_allowed),
        'discount', _q.real_discount_percent::text || '%',
        jsonb_build_object(
          'request_id', _result.id,
          'seller_id', _responsible_id,
          'requested_by', _uid,
          'seller_notes', NULLIF(btrim(_seller_notes), ''),
          'apparent_discount_percent', _q.discount_percent,
          'real_discount_percent', _q.real_discount_percent,
          'negotiation_markup_percent', COALESCE(_q.negotiation_markup_percent, 0),
          'max_allowed_percent', _max_allowed,
          'quote_snapshot_hash', _snapshot
        )
      );
    END IF;
  END IF;

  IF COALESCE(_q.negotiation_markup_percent, 0) > 0 THEN
    INSERT INTO public.admin_audit_log (
      user_id, action, resource_type, resource_id, request_id, source, status, details
    )
    SELECT
      _uid,
      'quote_negotiation_markup_applied',
      'quote',
      _quote_id::text,
      _result.id::text,
      'request_discount_approval_transactional',
      'success',
      jsonb_build_object(
        'approval_request_id', _result.id,
        'seller_id', _responsible_id,
        'requested_by', _uid,
        'negotiation_markup_percent', _q.negotiation_markup_percent,
        'apparent_discount_percent', _q.discount_percent,
        'real_discount_percent', _q.real_discount_percent,
        'max_allowed_percent', _max_allowed,
        'context', 'discount_approval_request'
      )
    WHERE NOT EXISTS (
      SELECT 1 FROM public.admin_audit_log aal
      WHERE aal.action = 'quote_negotiation_markup_applied'
        AND aal.resource_type = 'quote'
        AND aal.resource_id = _quote_id::text
        AND aal.details->>'context' = 'discount_approval_request'
        AND (
          aal.request_id = _result.id::text
          OR aal.details->>'approval_request_id' = _result.id::text
        )
    );
  END IF;

  RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quotes_validate_discount()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $function$
DECLARE
  _hard_cap numeric;
  _max_allowed numeric;
  _real_discount_pct numeric;
  _has_valid_approval boolean;
  _current_hash text;
  _seller_id uuid;
  _msg text;
  _decision_request_id uuid;
BEGIN
  IF NEW.status = 'expired' THEN RETURN NEW; END IF;
  IF current_setting('app.write_source', true) = 'cron_expire' THEN RETURN NEW; END IF;
  IF current_setting('request.jwt.claim.role', true) = 'service_role' THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  BEGIN
    _decision_request_id := NULLIF(
      current_setting('app.discount_approval_request_id', true), ''
    )::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    _decision_request_id := NULL;
  END;

  IF TG_OP = 'UPDATE'
     AND OLD.status = 'pending_approval' AND NEW.status = 'draft'
     AND _decision_request_id IS NOT NULL
     AND NEW.client_id IS NOT DISTINCT FROM OLD.client_id
     AND NEW.client_name IS NOT DISTINCT FROM OLD.client_name
     AND NEW.subtotal IS NOT DISTINCT FROM OLD.subtotal
     AND NEW.discount_percent IS NOT DISTINCT FROM OLD.discount_percent
     AND NEW.discount_amount IS NOT DISTINCT FROM OLD.discount_amount
     AND NEW.negotiation_markup_percent IS NOT DISTINCT FROM OLD.negotiation_markup_percent
     AND NEW.total IS NOT DISTINCT FROM OLD.total
     AND NEW.real_discount_percent IS NOT DISTINCT FROM OLD.real_discount_percent
     AND NEW.seller_id IS NOT DISTINCT FROM OLD.seller_id
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND EXISTS (
       SELECT 1 FROM public.discount_approval_requests dar
       WHERE dar.id = _decision_request_id AND dar.quote_id = NEW.id
         AND dar.status = 'rejected' AND dar.admin_id = auth.uid()
         AND dar.quote_snapshot_hash = public.compute_quote_snapshot_hash(NEW.id)
     ) THEN
    RETURN NEW;
  END IF;

  _seller_id := COALESCE(NEW.seller_id, NEW.created_by);
  IF _seller_id IS NULL THEN RETURN NEW; END IF;
  IF public.is_supervisor_or_above(_seller_id) THEN RETURN NEW; END IF;

  _real_discount_pct := COALESCE(NEW.real_discount_percent, 0);
  IF _real_discount_pct <= 0 THEN RETURN NEW; END IF;

  SELECT max_discount_percent, approval_required_above
  INTO _max_allowed, _hard_cap
  FROM public.seller_discount_limits WHERE user_id = _seller_id;
  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor sem limite de desconto cadastrado. Solicite ao admin que configure seu limite antes de salvar orcamentos.'
      USING ERRCODE = '23514';
  END IF;
  -- Alcada maxima (approval_required_above): acima dela nem a aprovacao do
  -- coordenador libera o desconto.
  IF _hard_cap IS NOT NULL AND _real_discount_pct > _hard_cap THEN
    RAISE EXCEPTION 'Desconto de % por cento acima da alcada maxima de % por cento: nem a aprovacao do coordenador libera.',
      ROUND(_real_discount_pct, 2), ROUND(_hard_cap, 2) USING ERRCODE = '23514';
  END IF;
  IF _real_discount_pct <= _max_allowed THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.status, 'draft') = 'pending_approval' THEN RETURN NEW; END IF;
    _msg := 'Desconto de ' || ROUND(_real_discount_pct, 2)::text ||
      ' por cento acima do seu limite de ' || ROUND(_max_allowed, 2)::text ||
      ' por cento. Para solicitar aprovacao, use o botao "Solicitar aprovacao ao coordenador" que cria o orcamento em status pendente.';
    RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
  END IF;

  _current_hash := public.compute_quote_snapshot_hash(NEW.id);
  SELECT EXISTS (
    SELECT 1 FROM public.discount_approval_requests
    WHERE quote_id = NEW.id AND status = 'approved'
      AND (valid_until IS NULL OR valid_until > now())
      AND requested_discount_percent >= _real_discount_pct
      AND quote_snapshot_hash = _current_hash
  ) INTO _has_valid_approval;
  IF _has_valid_approval THEN RETURN NEW; END IF;

  IF EXISTS (
    SELECT 1 FROM public.discount_approval_requests
    WHERE quote_id = NEW.id AND status = 'approved'
      AND ((valid_until IS NOT NULL AND valid_until <= now())
        OR quote_snapshot_hash <> _current_hash)
  ) THEN
    RAISE EXCEPTION 'Aprovacao anterior nao vale mais (orcamento foi alterado ou aprovacao expirou). Solicite nova aprovacao ao coordenador.'
      USING ERRCODE = '23514';
  END IF;

  IF COALESCE(NEW.status, 'draft') = 'pending_approval' THEN RETURN NEW; END IF;
  _msg := 'Desconto de ' || ROUND(_real_discount_pct, 2)::text ||
    ' por cento acima do seu limite de ' || ROUND(_max_allowed, 2)::text ||
    ' por cento. Solicite aprovacao ao coordenador antes de salvar.';
  RAISE EXCEPTION '%', _msg USING ERRCODE = '23514';
END;
$function$;

DO $post$
DECLARE
  _def text;
BEGIN
  FOR _def IN
    SELECT pg_get_functiondef(p.oid)
    FROM pg_catalog.pg_proc p
    WHERE p.oid IN (
      'public.assert_quote_discount_integrity(uuid)'::regprocedure,
      'public.request_discount_approval_transactional(uuid, text)'::regprocedure,
      'public.fn_quotes_validate_discount()'::regprocedure
    )
  LOOP
    IF strpos(_def, 'approval_required_above') = 0 THEN
      RAISE EXCEPTION 'Postcondition failed: funcao sem leitura de approval_required_above';
    END IF;
  END LOOP;
END
$post$;

COMMIT;
