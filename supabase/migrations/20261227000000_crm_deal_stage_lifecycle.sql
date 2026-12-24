-- ============================================================================
-- CRM interno — ciclo de vida do negócio (substituto do Bitrix24).
--
-- 1. `crm_deals.stage_source` ('quote' | 'manual'): distingue a etapa que veio
--    do status do orçamento no envio da que o vendedor definiu à mão na tela
--    de negócios (`fn_update_crm_deal_stage`).
-- 2. Reenvio do orçamento (`fn_sync_quote_to_crm`) preserva etapa/status
--    manual enquanto o orçamento continua aberto; quando o orçamento fecha
--    (approved/converted -> won, rejected/cancelled/expired -> lost) o
--    fechamento do orçamento prevalece.
-- 3. RPC `fn_update_crm_deal_stage`: move o negócio no funil e deriva
--    status/closed_at, com a mesma regra de permissão da leitura.
--
-- Rollback: supabase/rollbacks/20261227000000_rollback.sql
-- ============================================================================

ALTER TABLE public.crm_deals
  ADD COLUMN IF NOT EXISTS stage_source text NOT NULL DEFAULT 'quote';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crm_deals_stage_source_check'
  ) THEN
    ALTER TABLE public.crm_deals
      ADD CONSTRAINT crm_deals_stage_source_check
      CHECK (stage_source IN ('quote', 'manual'));
  END IF;
END
$$;

COMMENT ON COLUMN public.crm_deals.stage_source IS
  'Origem da etapa atual: quote (derivada do status do orçamento no envio) ou manual (movida na tela de negócios).';

-- ---------------------------------------------------------------------------
-- Envio do orçamento: substitui a versão de 20261221120000 preservando a
-- etapa manual enquanto o orçamento segue aberto.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_sync_quote_to_crm(
  p_quote_id uuid,
  p_pdf_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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

  INSERT INTO public.crm_deals (
    quote_id, organization_id, title, stage, status, amount, currency,
    quote_number, client_id, contact_id, client_name, client_company,
    client_email, client_phone, seller_id, pdf_url, created_by, last_synced_at,
    stage_source
  ) VALUES (
    v_quote.id, v_quote.organization_id, v_title, v_stage, v_status,
    coalesce(v_quote.total, 0), 'BRL',
    v_quote.quote_number, v_quote.client_id, v_quote.contact_id,
    v_quote.client_name, v_quote.client_company, v_quote.client_email,
    v_quote.client_phone, coalesce(v_quote.seller_id, v_quote.created_by),
    nullif(btrim(coalesce(p_pdf_url, '')), ''), v_uid, now(), 'quote'
  )
  ON CONFLICT (quote_id) DO UPDATE SET
    organization_id = EXCLUDED.organization_id,
    title = EXCLUDED.title,
    stage = CASE
      WHEN public.crm_deals.stage_source = 'manual' AND EXCLUDED.status = 'open'
        THEN public.crm_deals.stage
      ELSE EXCLUDED.stage
    END,
    status = CASE
      WHEN public.crm_deals.stage_source = 'manual' AND EXCLUDED.status = 'open'
        THEN public.crm_deals.status
      ELSE EXCLUDED.status
    END,
    stage_source = CASE
      WHEN public.crm_deals.stage_source = 'manual' AND EXCLUDED.status = 'open'
        THEN 'manual'
      ELSE 'quote'
    END,
    amount = EXCLUDED.amount,
    quote_number = EXCLUDED.quote_number,
    client_id = EXCLUDED.client_id,
    contact_id = EXCLUDED.contact_id,
    client_name = EXCLUDED.client_name,
    client_company = EXCLUDED.client_company,
    client_email = EXCLUDED.client_email,
    client_phone = EXCLUDED.client_phone,
    seller_id = EXCLUDED.seller_id,
    pdf_url = coalesce(EXCLUDED.pdf_url, public.crm_deals.pdf_url),
    updated_at = now(),
    last_synced_at = now(),
    closed_at = CASE
      WHEN (CASE
        WHEN public.crm_deals.stage_source = 'manual' AND EXCLUDED.status = 'open'
          THEN public.crm_deals.status
        ELSE EXCLUDED.status
      END) = 'open' THEN NULL
      ELSE coalesce(public.crm_deals.closed_at, now())
    END,
    -- Reenvio explícito do orçamento reviva um negócio que estava soft-deletado.
    deleted_at = NULL
  RETURNING * INTO v_deal;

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
$$;

-- ---------------------------------------------------------------------------
-- RPC de funil: move o negócio de etapa e deriva status/closed_at
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_update_crm_deal_stage(
  p_deal_id uuid,
  p_stage text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_deal public.crm_deals%ROWTYPE;
  v_status text;
  v_allowed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_AUTENTICADO',
      'error', 'Sessão sem usuário autenticado.');
  END IF;

  IF p_stage IS NULL OR p_stage NOT IN ('new', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ETAPA_INVALIDA',
      'error', 'Etapa inválida para o negócio.');
  END IF;

  SELECT * INTO v_deal
    FROM public.crm_deals
   WHERE id = p_deal_id AND deleted_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_ENCONTRADO',
      'error', 'Negócio não encontrado.');
  END IF;

  v_allowed := public.is_admin_or_above(v_uid)
    OR public.is_coord_or_above(v_uid)
    OR public.is_supervisor_or_above(v_uid)
    OR coalesce(v_deal.seller_id = v_uid, false)
    OR coalesce(v_deal.created_by = v_uid, false);

  IF NOT v_allowed THEN
    SELECT EXISTS (
      SELECT 1 FROM public.quotes q
      WHERE q.id = v_deal.quote_id
        AND (
          coalesce(q.seller_id = v_uid, false)
          OR coalesce(q.created_by = v_uid, false)
          OR coalesce(q.assigned_to = v_uid, false)
        )
    ) INTO v_allowed;
  END IF;

  IF NOT v_allowed THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SEM_PERMISSAO',
      'error', 'Você não tem permissão para alterar este negócio.');
  END IF;

  v_status := CASE p_stage WHEN 'won' THEN 'won' WHEN 'lost' THEN 'lost' ELSE 'open' END;

  IF v_deal.stage = p_stage AND v_deal.status = v_status THEN
    RETURN jsonb_build_object('ok', true, 'deal_id', v_deal.id,
      'deal_number', v_deal.deal_number, 'stage', v_deal.stage,
      'status', v_deal.status, 'stage_source', v_deal.stage_source,
      'unchanged', true);
  END IF;

  UPDATE public.crm_deals SET
    stage = p_stage,
    status = v_status,
    stage_source = 'manual',
    closed_at = CASE WHEN v_status = 'open' THEN NULL ELSE coalesce(closed_at, now()) END,
    updated_at = now()
  WHERE id = v_deal.id
  RETURNING * INTO v_deal;

  RETURN jsonb_build_object(
    'ok', true,
    'deal_id', v_deal.id,
    'deal_number', v_deal.deal_number,
    'stage', v_deal.stage,
    'status', v_deal.status,
    'stage_source', v_deal.stage_source,
    'message', format('Negócio #%s atualizado.', v_deal.deal_number)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_update_crm_deal_stage(uuid, text) IS
  'Move o negócio do CRM interno para outra etapa do funil (new, qualified, proposal_sent, negotiation, won, lost), derivando status/closed_at e marcando stage_source = manual.';

REVOKE ALL ON FUNCTION public.fn_update_crm_deal_stage(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_update_crm_deal_stage(uuid, text) TO authenticated, service_role;
