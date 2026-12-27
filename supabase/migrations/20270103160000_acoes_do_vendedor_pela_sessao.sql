-- Acoes do vendedor no ciclo do orcamento usam a pessoa da sessao.
--
-- Rollback: supabase/rollbacks/20270103160000_rollback.sql
--
-- As acoes do vendedor feitas pela edge quotes-lifecycle passam a rodar em nome da pessoa logada, com as mesmas
-- conferencias de dono, equipe e papel do resto do orcamento. O link de aprovacao respondia "not_authenticated".
--
-- Nao muda a decisao de 13/12/2026: aprovacao e pedido ficam no Promo Champions. A trava de status
-- (20261224190000) segue valendo, e as rotinas continuam fechadas para o navegador.
-- Reaplicavel. Nao muda dado.

-- O codigo do link vinha de gen_random_bytes sem o esquema: a funcao mora em extensions e nao era achada.
CREATE OR REPLACE FUNCTION public.generate_secure_token()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  NEW.token := encode(extensions.gen_random_bytes(32), 'hex');
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_quote_approval_link(_quote_id uuid, _client_name text DEFAULT NULL::text, _client_email text DEFAULT NULL::text, _validity_days integer DEFAULT 30)
 RETURNS TABLE(token text, expires_at timestamp with time zone, reused boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
    public.user_is_org_member(_quote.organization_id)
    AND (public.is_coord_or_above(_seller)
         OR coalesce(_seller IN (_quote.seller_id, _quote.created_by, _quote.assigned_to), false))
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
;

CREATE OR REPLACE FUNCTION public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_quote       RECORD;
  v_order_id    UUID;
  v_order_number TEXT;
  v_item        RECORD;
  v_new_item_id UUID;
  v_actor_id    UUID;
BEGIN
  -- ── 1. Carrega o orçamento e confere a pessoa da sessão ──────────────────
  -- Sem sessão (automação interna) vale quem chamou; a função é só do servidor.
  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND OR (auth.uid() IS NOT NULL AND NOT (
       public.user_is_org_member(v_quote.organization_id)
       AND (public.is_coord_or_above(auth.uid())
            OR coalesce(auth.uid() IN (v_quote.seller_id, v_quote.created_by, v_quote.assigned_to), false))
     )) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_quote.status != 'approved' THEN
    RAISE EXCEPTION 'Apenas orçamentos aprovados podem ser convertidos';
  END IF;
  IF EXISTS (SELECT 1 FROM public.orders WHERE quote_id = p_quote_id) THEN
    RAISE EXCEPTION 'Este orçamento já foi convertido em pedido';
  END IF;

  -- ── 2. Cria o pedido ──────────────────────────────────────────────────────
  INSERT INTO public.orders (
    seller_id, organization_id, quote_id, client_id, client_name, client_email,
    client_phone, client_company, subtotal, discount_amount, shipping_cost,
    shipping_type, total, payment_terms, delivery_time, notes, internal_notes,
    status, fulfillment_status
  ) VALUES (
    COALESCE(v_quote.seller_id, p_seller_id),
    COALESCE(v_quote.organization_id, p_organization_id),
    p_quote_id,
    v_quote.client_id, v_quote.client_name, v_quote.client_email,
    v_quote.client_phone, v_quote.client_company,
    v_quote.subtotal, v_quote.discount_amount, v_quote.shipping_cost,
    v_quote.shipping_type, v_quote.total, v_quote.payment_terms,
    v_quote.delivery_time, v_quote.notes, v_quote.internal_notes,
    'confirmed', 'pending'
  ) RETURNING id, order_number INTO v_order_id, v_order_number;

  -- ── 3. Copia itens ────────────────────────────────────────────────────────
  FOR v_item IN SELECT * FROM public.quote_items WHERE quote_id = p_quote_id LOOP
    INSERT INTO public.order_items (
      order_id, quote_item_id, product_id, product_sku, product_name,
      product_image_url, quantity, unit_price, subtotal,
      discount_amount, personalization_cost
    ) VALUES (
      v_order_id, v_item.id, v_item.product_id, v_item.product_sku, v_item.product_name,
      v_item.product_image_url, v_item.quantity, v_item.unit_price, v_item.subtotal,
      COALESCE(v_item.discount_amount, 0), COALESCE(v_item.personalization_cost, 0)
    ) RETURNING id INTO v_new_item_id;
  END LOOP;

  -- ── 4. Atualiza status do orçamento ───────────────────────────────────────
  UPDATE public.quotes
  SET    status = 'converted',
         converted_to_order_id = v_order_id,
         converted_at = now()
  WHERE  id = p_quote_id;

  -- ── 5. Audit trail ────────────────────────────────────────────────────────
  v_actor_id := COALESCE(auth.uid(), p_seller_id);
  IF v_actor_id IS NOT NULL THEN
    INSERT INTO public.quote_history (quote_id, user_id, action, description, metadata)
    VALUES (
      p_quote_id,
      v_actor_id,
      'converted',
      format('Orçamento %s convertido em pedido %s',
             v_quote.quote_number, v_order_number),
      jsonb_build_object(
        'order_id',     v_order_id,
        'order_number', v_order_number,
        'total',        v_quote.total,
        'n_items',      (SELECT count(*) FROM public.order_items WHERE order_id = v_order_id)
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'id',           v_order_id,
    'order_number', v_order_number,
    'status',       'confirmed',
    'total',        v_quote.total
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.quote_acao_do_vendedor(_ator uuid, _acao text, _quote_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  _quote public.quotes%ROWTYPE;
  _link  jsonb;
BEGIN
  IF _ator IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  -- vale ate o fim desta transacao
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', _ator, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', _ator::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  -- inexistente e sem acesso respondem igual
  SELECT * INTO _quote FROM public.quotes WHERE id = _quote_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  IF _acao = 'link_de_aprovacao' THEN
    SELECT jsonb_agg(to_jsonb(l)) INTO _link FROM public.create_quote_approval_link(_quote_id) l;
    RETURN _link;
  ELSIF _acao = 'converter_em_pedido' THEN
    RETURN public.convert_quote_to_order(_quote_id, _quote.seller_id, _quote.organization_id);
  END IF;
  RAISE EXCEPTION 'acao_invalida' USING ERRCODE = '22023';
END;
$function$;

REVOKE ALL ON FUNCTION public.convert_quote_to_order(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_quote_approval_link(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.quote_acao_do_vendedor(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_acao_do_vendedor(uuid, text, uuid) TO service_role;
COMMENT ON FUNCTION public.quote_acao_do_vendedor(uuid, text, uuid) IS
  'Executa a acao do vendedor em nome da pessoa da sessao, informada pela edge quotes-lifecycle. So o servidor chama.';
