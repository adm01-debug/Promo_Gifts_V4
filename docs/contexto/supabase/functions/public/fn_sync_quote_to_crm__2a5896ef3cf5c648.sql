CREATE OR REPLACE FUNCTION public.fn_sync_quote_to_crm(p_quote_id uuid, p_pdf_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_quote public.quotes%ROWTYPE;
  v_deal public.crm_deals%ROWTYPE;
  v_items integer;
  v_stage text;
  v_status text;
  v_title text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_AUTENTICADO',
      'error', 'Sessão sem usuário autenticado.');
  END IF;

  SELECT * INTO v_quote FROM public.quotes WHERE id = p_quote_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_ENCONTRADO',
      'error', 'Orçamento não encontrado.');
  END IF;

  -- coalesce: assigned_to/created_by podem ser NULL; sem isso a comparacao
  -- vira NULL, o NOT vira NULL e o IF nao dispara (qualquer um enviaria).
  IF NOT (
    public.is_admin_or_above(v_uid)
    OR public.is_coord_or_above(v_uid)
    OR public.is_supervisor_or_above(v_uid)
    OR coalesce(v_quote.seller_id = v_uid, false)
    OR coalesce(v_quote.created_by = v_uid, false)
    OR coalesce(v_quote.assigned_to = v_uid, false)
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SEM_PERMISSAO',
      'error', 'Você não tem permissão para enviar este orçamento ao CRM.');
  END IF;

  SELECT count(*) INTO v_items FROM public.quote_items WHERE quote_id = p_quote_id;
  IF v_items = 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SEM_ITENS',
      'error', 'Orçamento sem itens: adicione produtos antes de enviar ao CRM.');
  END IF;

  v_stage := CASE v_quote.status
    WHEN 'draft' THEN 'new'
    WHEN 'pending' THEN 'proposal_sent'
    WHEN 'pending_approval' THEN 'qualified'
    WHEN 'sent' THEN 'proposal_sent'
    WHEN 'viewed' THEN 'negotiation'
    WHEN 'approved' THEN 'won'
    WHEN 'converted' THEN 'won'
    WHEN 'rejected' THEN 'lost'
    WHEN 'cancelled' THEN 'lost'
    WHEN 'expired' THEN 'lost'
    ELSE 'new'
  END;
  v_status := CASE v_stage WHEN 'won' THEN 'won' WHEN 'lost' THEN 'lost' ELSE 'open' END;

  v_title := 'Orçamento ' || coalesce(
    nullif(btrim(v_quote.quote_number), ''),
    left(v_quote.id::text, 8)
  ) || ' — ' || coalesce(
    nullif(btrim(v_quote.client_company), ''),
    nullif(btrim(v_quote.client_name), ''),
    'Cliente'
  );

  -- Upsert sem ON CONFLICT: o 1:1 do orcamento e um indice PARCIAL
  -- (`crm_deals_quote_id_unique ... WHERE quote_id IS NOT NULL`) e o Postgres
  -- nao infere indice parcial por `ON CONFLICT (quote_id)`. SELECT ... FOR
  -- UPDATE serializa dois envios simultaneos do mesmo orcamento.
  SELECT * INTO v_deal
  FROM public.crm_deals
  WHERE quote_id = p_quote_id
  FOR UPDATE;

  IF FOUND THEN
    -- Mesma regra do upsert anterior: etapa manual sobrevive enquanto o
    -- orcamento segue aberto; o fechamento do orcamento prevalece.
    DECLARE
      v_preserva boolean := (v_deal.stage_source = 'manual' AND v_status = 'open');
      v_novo_stage text := CASE WHEN v_preserva THEN v_deal.stage ELSE v_stage END;
      v_novo_status text := CASE WHEN v_preserva THEN v_deal.status ELSE v_status END;
    BEGIN
      UPDATE public.crm_deals SET
        organization_id = v_quote.organization_id,
        title = v_title,
        stage = v_novo_stage,
        status = v_novo_status,
        stage_source = CASE WHEN v_preserva THEN 'manual' ELSE 'quote' END,
        amount = coalesce(v_quote.total, 0),
        currency = 'BRL',
        quote_number = v_quote.quote_number,
        client_id = v_quote.client_id,
        contact_id = v_quote.contact_id,
        client_name = v_quote.client_name,
        client_company = v_quote.client_company,
        client_email = v_quote.client_email,
        client_phone = v_quote.client_phone,
        seller_id = coalesce(v_quote.seller_id, v_quote.created_by),
        pdf_url = coalesce(nullif(btrim(coalesce(p_pdf_url, '')), ''), public.crm_deals.pdf_url),
        -- Reenvio explicito do orcamento reviva um negocio soft-deletado.
        deleted_at = NULL,
        updated_at = now(),
        last_synced_at = now(),
        closed_at = CASE
          WHEN v_novo_status = 'open' THEN NULL
          ELSE coalesce(public.crm_deals.closed_at, now())
        END
      WHERE id = v_deal.id
      RETURNING * INTO v_deal;
    END;
  ELSE
    INSERT INTO public.crm_deals (
      quote_id, organization_id, title, stage, status, amount, currency,
      quote_number, client_id, contact_id, client_name, client_company,
      client_email, client_phone, seller_id, pdf_url, created_by, last_synced_at,
      stage_source, source
    ) VALUES (
      v_quote.id, v_quote.organization_id, v_title, v_stage, v_status,
      coalesce(v_quote.total, 0), 'BRL',
      v_quote.quote_number, v_quote.client_id, v_quote.contact_id,
      v_quote.client_name, v_quote.client_company, v_quote.client_email,
      v_quote.client_phone, coalesce(v_quote.seller_id, v_quote.created_by),
      nullif(btrim(coalesce(p_pdf_url, '')), ''), v_uid, now(), 'quote',
      'promo_gifts'
    )
    RETURNING * INTO v_deal;
  END IF;

  -- Itens removidos do orçamento saem do negócio.
  DELETE FROM public.crm_deal_items d
  WHERE d.deal_id = v_deal.id
    AND (
      d.quote_item_id IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM public.quote_items qi
        WHERE qi.id = d.quote_item_id AND qi.quote_id = p_quote_id
      )
    );

  INSERT INTO public.crm_deal_items (
    deal_id, quote_item_id, product_id, product_sku, product_name,
    color_name, quantity, unit_price, subtotal
  )
  SELECT
    v_deal.id, qi.id, qi.product_id, qi.product_sku, qi.product_name,
    qi.color_name, greatest(coalesce(qi.quantity, 1), 1),
    coalesce(qi.unit_price, 0),
    coalesce(qi.subtotal, coalesce(qi.unit_price, 0) * greatest(coalesce(qi.quantity, 1), 1))
  FROM public.quote_items qi
  WHERE qi.quote_id = p_quote_id
  ON CONFLICT (deal_id, quote_item_id) DO UPDATE SET
    product_id = EXCLUDED.product_id,
    product_sku = EXCLUDED.product_sku,
    product_name = EXCLUDED.product_name,
    color_name = EXCLUDED.color_name,
    quantity = EXCLUDED.quantity,
    unit_price = EXCLUDED.unit_price,
    subtotal = EXCLUDED.subtotal;

  -- synced_to_bitrix e mantido como espelho de "sincronizado com o CRM":
  -- chips/relatorios da tela de orcamentos dependem da coluna e continuam
  -- funcionando com o CRM interno, sem leitura de coluna legada do Bitrix.
  UPDATE public.quotes
    SET crm_deal_id = v_deal.id,
        crm_synced_at = now(),
        synced_to_bitrix = true
  WHERE id = p_quote_id;

  RETURN jsonb_build_object(
    'ok', true,
    'deal_id', v_deal.id,
    'deal_number', v_deal.deal_number,
    'stage', v_deal.stage,
    'status', v_deal.status,
    'quote_id', p_quote_id,
    'quote_number', v_deal.quote_number,
    'message', format('Orçamento enviado ao CRM Promo (negócio #%s)', v_deal.deal_number)
  );
END;
$function$
