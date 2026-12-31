-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103214000_preco_livre_pede_aprovacao.sql
-- As colunas novas ficam (o motivo dos pedidos ja feitos e registro); so deixam de ser usadas. A regra dar_insert_scope
-- volta ao texto anterior. Pedido aprovado com a impressao nova precisa ser pedido de novo.
CREATE OR REPLACE FUNCTION public.assert_quote_discount_integrity(_quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _approval_above numeric;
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

  SELECT max_discount_percent INTO _max_allowed
  FROM public.seller_discount_limits
  WHERE user_id = _owner_id;

  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor sem limite de desconto cadastrado.' USING ERRCODE = '23514';
  END IF;
  -- P0 #56: dentro de max_discount_percent mas acima da alçada -> exige aprovação.
  _approval_above := public.quote_discount_approval_threshold(_owner_id);
  IF _q.real_discount_percent <= _max_allowed
     AND (_approval_above IS NULL OR _q.real_discount_percent <= _approval_above) THEN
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

CREATE OR REPLACE FUNCTION public.request_discount_approval_transactional(_quote_id uuid, _seller_notes text DEFAULT NULL::text)
 RETURNS discount_approval_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _approval_above numeric;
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
  SELECT max_discount_percent INTO _max_allowed
  FROM public.seller_discount_limits WHERE user_id = _responsible_id;
  IF _max_allowed IS NULL THEN
    RAISE EXCEPTION 'Vendedor responsável sem limite de desconto cadastrado.'
      USING ERRCODE = '23514';
  END IF;
  -- P0 #56: também precisa abrir solicitação quem passou da alçada separada.
  _approval_above := public.quote_discount_approval_threshold(_responsible_id);
  IF COALESCE(_q.real_discount_percent, 0) <= _max_allowed
     AND (_approval_above IS NULL OR COALESCE(_q.real_discount_percent, 0) <= _approval_above) THEN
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

CREATE OR REPLACE FUNCTION public.notify_discount_approval_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE seller_name TEXT; quote_num TEXT; admin_user RECORD;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    SELECT full_name INTO seller_name FROM public.profiles WHERE user_id = NEW.seller_id;
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    FOR admin_user IN SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' LOOP
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (admin_user.user_id, 'Desconto acima do limite',
        COALESCE(seller_name, 'Vendedor') || ' solicitou ' || NEW.requested_discount_percent || '% de desconto no orcamento ' || COALESCE(quote_num, '') || ' (limite: ' || NEW.max_allowed_percent || '%).',
        'warning', 'quotes',
        '/admin/usuarios?tab=discounts&request=' || NEW.id::text,
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num, 'seller_id', NEW.seller_id, 'requested_pct', NEW.requested_discount_percent, 'max_pct', NEW.max_allowed_percent));
    END LOOP;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    IF NEW.status = 'approved' THEN
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, 'Desconto aprovado!',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' foi aprovado.',
        'success', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    ELSE
      INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
      VALUES (NEW.seller_id, 'Desconto recusado',
        'Seu desconto de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' foi recusado.' || COALESCE(' Motivo: ' || NEW.admin_notes, ''),
        'warning', 'quotes', '/orcamentos',
        jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num));
    END IF;
  END IF;
  -- Expiracao (cron): o vendedor precisa saber que perdeu a solicitacao/aprovacao.
  IF TG_OP = 'UPDATE' AND NEW.status = 'expired' AND OLD.status IS DISTINCT FROM 'expired' THEN
    SELECT quote_number INTO quote_num FROM public.quotes WHERE id = NEW.quote_id;
    INSERT INTO public.workspace_notifications (user_id, title, message, type, category, action_url, metadata)
    VALUES (NEW.seller_id, 'Pedido de desconto expirou',
      CASE
        WHEN OLD.status = 'approved' THEN
          'A aprovacao de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' venceu em ' || to_char(COALESCE(NEW.valid_until, now()), 'DD/MM/YYYY') || '. Solicite novamente se ainda precisar do desconto.'
        ELSE
          'Seu pedido de ' || NEW.requested_discount_percent || '% no orcamento ' || COALESCE(quote_num, '') || ' expirou sem resposta do supervisor. Solicite novamente.'
      END,
      'warning', 'quotes', '/orcamentos',
      jsonb_build_object('request_id', NEW.id, 'quote_id', NEW.quote_id, 'quote_number', quote_num,
                         'status_anterior', OLD.status, 'valid_until', NEW.valid_until));
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_quote_items_assert_moq()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_min_qty integer;
BEGIN
  -- Componente de kit: já validado na quantidade total da linha por
  -- create_kit_quote_transactional, com a mesma fonte (vw_products_min_quantity).
  IF NEW.kit_group_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Item manual/sem produto de catálogo: nada a validar.
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT v.effective_min_quantity INTO v_min_qty
  FROM public.vw_products_min_quantity v
  WHERE v.id = NEW.product_id;

  IF COALESCE(v_min_qty, 1) > 1 AND NEW.quantity < v_min_qty THEN
    RAISE EXCEPTION
      'Quantidade % abaixo da quantidade mínima de venda (%) para este produto.',
      NEW.quantity, v_min_qty
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.compute_quote_snapshot_hash(_quote_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  _hash_input text;
  _quote_data text;
  _items_data text;
  _personalizations_data text;
BEGIN
  SELECT 
    COALESCE(client_id::text, '') || '|' ||
    COALESCE(client_name, '') || '|' ||
    COALESCE(subtotal::text, '0') || '|' ||
    COALESCE(discount_percent::text, '0') || '|' ||
    COALESCE(discount_amount::text, '0') || '|' ||
    COALESCE(negotiation_markup_percent::text, '0') || '|' ||
    COALESCE(total::text, '0')
  INTO _quote_data
  FROM public.quotes
  WHERE id = _quote_id;

  -- FIX QBP-02: usa product_id + sort_order como chave estável (sem qi.id volátil)
  SELECT COALESCE(string_agg(
    COALESCE(qi.product_id::text, '') || ':' ||
    COALESCE(qi.product_sku, '') || ':' ||
    COALESCE(qi.quantity::text, '0') || ':' ||
    COALESCE(qi.unit_price::text, '0') || ':' ||
    COALESCE(qi.subtotal::text, '0'),
    '|' ORDER BY qi.sort_order, qi.product_id
  ), '') INTO _items_data
  FROM public.quote_items qi
  WHERE qi.quote_id = _quote_id;

  -- FIX QBP-02: personalizations sem qip.id
  SELECT COALESCE(string_agg(
    COALESCE(qip.technique_id::text, '') || ':' ||
    COALESCE(qip.colors_count::text, '0') || ':' ||
    COALESCE(qip.positions_count::text, '0') || ':' ||
    COALESCE(qip.total_cost::text, '0'),
    '|' ORDER BY qi.sort_order, qip.technique_id
  ), '') INTO _personalizations_data
  FROM public.quote_item_personalizations qip
  JOIN public.quote_items qi ON qi.id = qip.quote_item_id
  WHERE qi.quote_id = _quote_id;

  _hash_input := COALESCE(_quote_data, '') || '||' || 
                 COALESCE(_items_data, '') || '||' || 
                 COALESCE(_personalizations_data, '');

  RETURN encode(extensions.digest(_hash_input, 'sha1'), 'hex');
END;
$function$;

drop trigger if exists trg_dar_motivos on public.discount_approval_requests;
drop function if exists public.fn_dar_motivos();
drop policy if exists dar_insert_scope on public.discount_approval_requests;
create policy dar_insert_scope on public.discount_approval_requests for insert to authenticated
  with check (seller_id = (select auth.uid()));
drop function if exists public.fn_quote_motivos_de_aprovacao(uuid);
drop function if exists public.fn_quote_motivos_texto(text[]);
drop function if exists public.fn_quote_itens_a_conferir(uuid);
drop function if exists public.fn_quote_itens_fora_do_catalogo(uuid);
drop function if exists public.fn_menor_preco_de_gravacao(text, text);
drop function if exists public.fn_texto_sem_enfeite(text);
drop function if exists public.fn_quote_marcar_conferido(uuid, text, boolean);
commit;
