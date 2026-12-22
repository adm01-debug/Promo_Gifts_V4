CREATE OR REPLACE FUNCTION public.fn_update_crm_deal_stage(p_deal_id uuid, p_stage text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
