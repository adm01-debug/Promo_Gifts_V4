CREATE OR REPLACE FUNCTION public.fn_create_crm_deal(p_title text, p_client_id uuid DEFAULT NULL::uuid, p_client_name text DEFAULT NULL::text, p_client_company text DEFAULT NULL::text, p_client_email text DEFAULT NULL::text, p_client_phone text DEFAULT NULL::text, p_amount numeric DEFAULT 0, p_stage text DEFAULT 'new'::text, p_seller_id uuid DEFAULT NULL::uuid, p_organization_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_stage text := coalesce(nullif(btrim(p_stage), ''), 'new');
  v_seller uuid;
  v_deal public.crm_deals%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NAO_AUTENTICADO',
      'error', 'Sessão sem usuário autenticado.');
  END IF;

  IF v_title = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'TITULO_OBRIGATORIO',
      'error', 'Informe o título do negócio.');
  END IF;

  IF p_amount IS NOT NULL AND p_amount < 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'VALOR_INVALIDO',
      'error', 'O valor do negócio não pode ser negativo.');
  END IF;

  IF NOT public.is_crm_stage(v_stage) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ESTAGIO_INVALIDO',
      'error', format('Estágio inválido: %s.', v_stage));
  END IF;

  -- Vendedor: quem cria e dono do negocio; um gestor pode atribuir a outro.
  v_seller := v_uid;
  IF p_seller_id IS NOT NULL AND p_seller_id <> v_uid THEN
    IF NOT (
      public.is_admin_or_above(v_uid)
      OR public.is_coord_or_above(v_uid)
      OR public.is_supervisor_or_above(v_uid)
    ) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'SEM_PERMISSAO',
        'error', 'Você só pode criar negócio para você mesmo.');
    END IF;
    v_seller := p_seller_id;
  END IF;

  -- Quote NULL so passa pelo CHECK com source = 'manual' e stage_source
  -- 'manual': a etapa do negocio avulso e do vendedor, nao de um orcamento.
  INSERT INTO public.crm_deals (
    quote_id, organization_id, title, stage, status, amount, currency,
    client_id, client_name, client_company, client_email, client_phone,
    seller_id, source, stage_source, created_by, last_synced_at, closed_at
  ) VALUES (
    NULL, p_organization_id, v_title, v_stage,
    CASE v_stage WHEN 'won' THEN 'won' WHEN 'lost' THEN 'lost' ELSE 'open' END,
    coalesce(p_amount, 0), 'BRL',
    p_client_id, nullif(btrim(coalesce(p_client_name, '')), ''),
    nullif(btrim(coalesce(p_client_company, '')), ''),
    nullif(btrim(coalesce(p_client_email, '')), ''),
    nullif(btrim(coalesce(p_client_phone, '')), ''),
    v_seller, 'manual', 'manual', v_uid, now(),
    CASE WHEN v_stage IN ('won', 'lost') THEN now() ELSE NULL END
  )
  RETURNING * INTO v_deal;

  RETURN jsonb_build_object('ok', true, 'deal_id', v_deal.id,
    'deal_number', v_deal.deal_number, 'stage', v_deal.stage,
    'status', v_deal.status, 'stage_source', v_deal.stage_source);
END;
$function$
