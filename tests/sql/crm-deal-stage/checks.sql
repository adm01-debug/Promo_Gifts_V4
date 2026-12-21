-- Checagens do ciclo de vida do negocio do CRM interno:
-- etapa manual x status do orcamento, permissoes e derivacao de status.
\set ON_ERROR_STOP on
SET search_path = public, pg_temp;

\echo '1. vendedor dono envia orcamento: nasce com stage_source=quote e aberto'
SET test.uid = '11111111-1111-1111-1111-111111111111';
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'envio falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.stage <> 'proposal_sent' OR v_deal.status <> 'open' THEN
    RAISE EXCEPTION 'negocio inicial errado: % / %', v_deal.stage, v_deal.status;
  END IF;
  IF v_deal.stage_source <> 'quote' THEN RAISE EXCEPTION 'stage_source inicial deveria ser quote'; END IF;
  IF v_deal.closed_at IS NOT NULL THEN RAISE EXCEPTION 'closed_at deveria ser nulo'; END IF;
END $$;

\echo '2. vendedor dono move para negotiation (manual, aberto)'
DO $$
DECLARE r jsonb; v_deal_id uuid;
BEGIN
  SELECT id INTO v_deal_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_deal_id, 'negotiation');
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'move falhou: %', r; END IF;
  IF r->>'stage' <> 'negotiation' OR r->>'status' <> 'open' THEN RAISE EXCEPTION 'retorno errado: %', r; END IF;
  IF r->>'stage_source' <> 'manual' THEN RAISE EXCEPTION 'stage_source deveria ser manual: %', r; END IF;
  IF (SELECT closed_at FROM public.crm_deals WHERE id = v_deal_id) IS NOT NULL THEN
    RAISE EXCEPTION 'closed_at deveria seguir nulo em etapa aberta';
  END IF;
END $$;

\echo '3. reenvio do orcamento aberto preserva a etapa manual'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'reenvio falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.stage <> 'negotiation' OR v_deal.stage_source <> 'manual' THEN
    RAISE EXCEPTION 'reenvio sobrescreveu etapa manual: % / %', v_deal.stage, v_deal.stage_source;
  END IF;
  IF v_deal.status <> 'open' THEN RAISE EXCEPTION 'status deveria continuar open'; END IF;
END $$;

\echo '4. vendedor dono marca won: status won e closed_at preenchido'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE;
BEGIN
  r := public.fn_update_crm_deal_stage(
    (SELECT id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'won');
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'status' <> 'won' THEN RAISE EXCEPTION 'won falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.closed_at IS NULL THEN RAISE EXCEPTION 'closed_at deveria ser preenchido no fechamento'; END IF;
END $$;

\echo '5. reenvio do orcamento ainda aberto nao reabre nem sobrescreve o fechamento manual'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'reenvio falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.stage <> 'won' OR v_deal.status <> 'won' OR v_deal.closed_at IS NULL THEN
    RAISE EXCEPTION 'reenvio desfez fechamento manual: % / %', v_deal.stage, v_deal.status;
  END IF;
END $$;

\echo '6. orcamento aprovado: fechamento do orcamento prevalece e volta a fonte quote'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE;
BEGIN
  UPDATE public.quotes SET status = 'approved' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'reenvio falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.stage <> 'won' OR v_deal.status <> 'won' THEN
    RAISE EXCEPTION 'approved deveria ser won: % / %', v_deal.stage, v_deal.status;
  END IF;
  IF v_deal.stage_source <> 'quote' THEN
    RAISE EXCEPTION 'fechamento pelo orcamento deveria voltar stage_source para quote: %', v_deal.stage_source;
  END IF;
  IF v_deal.closed_at IS NULL THEN RAISE EXCEPTION 'closed_at deveria continuar preenchido'; END IF;
END $$;

\echo '7. vendedor dono marca lost (manual) e orcamento reaberto nao desfaz'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_id, 'lost');
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'status' <> 'lost' THEN RAISE EXCEPTION 'lost falhou: %', r; END IF;
  UPDATE public.quotes SET status = 'sent' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'reenvio falhou: %', r; END IF;
  SELECT * INTO v_deal FROM public.crm_deals WHERE id = v_id;
  IF v_deal.stage <> 'lost' OR v_deal.status <> 'lost' OR v_deal.stage_source <> 'manual' THEN
    RAISE EXCEPTION 'orcamento voltar para sent desfez perda manual: % / % / %', v_deal.stage, v_deal.status, v_deal.stage_source;
  END IF;
END $$;

\echo '8. reabrir negocio manualmente zera closed_at e reenvio mantem negotiation'
DO $$
DECLARE r jsonb; v_deal public.crm_deals%ROWTYPE; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_id, 'negotiation');
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'status' <> 'open' THEN RAISE EXCEPTION 'reabertura falhou: %', r; END IF;
  IF (SELECT closed_at FROM public.crm_deals WHERE id = v_id) IS NOT NULL THEN
    RAISE EXCEPTION 'reabertura deveria limpar closed_at';
  END IF;
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  SELECT * INTO v_deal FROM public.crm_deals WHERE id = v_id;
  IF v_deal.stage <> 'negotiation' OR v_deal.status <> 'open' OR v_deal.stage_source <> 'manual' THEN
    RAISE EXCEPTION 'reenvio apos reabertura mexeu na etapa: % / % / %', v_deal.stage, v_deal.status, v_deal.stage_source;
  END IF;
END $$;

\echo '9. repetir a mesma etapa e idempotente (unchanged)'
DO $$
DECLARE r jsonb; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_id, 'negotiation');
  IF (r->>'ok')::boolean IS NOT TRUE OR (r->>'unchanged')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'mesma etapa deveria ser unchanged: %', r;
  END IF;
END $$;

\echo '10. vendedor intruso nao move negocio de terceiro'
SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_id, 'won');
  IF (r->>'ok')::boolean IS NOT FALSE OR r->>'code' <> 'SEM_PERMISSAO' THEN
    RAISE EXCEPTION 'intruso moveu negocio alheio: %', r;
  END IF;
  IF (SELECT stage FROM public.crm_deals WHERE id = v_id) <> 'negotiation' THEN
    RAISE EXCEPTION 'etapa mudou apesar da recusa';
  END IF;
END $$;

\echo '11. negocio inexistente, etapa invalida/nula e sessao anonima'
SET test.uid = '11111111-1111-1111-1111-111111111111';
DO $$
DECLARE r jsonb; v_id uuid;
BEGIN
  r := public.fn_update_crm_deal_stage(gen_random_uuid(), 'won');
  IF r->>'code' <> 'NAO_ENCONTRADO' THEN RAISE EXCEPTION 'inexistente: %', r; END IF;

  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_update_crm_deal_stage(v_id, 'foo');
  IF r->>'code' <> 'ETAPA_INVALIDA' THEN RAISE EXCEPTION 'etapa invalida: %', r; END IF;
  r := public.fn_update_crm_deal_stage(v_id, NULL);
  IF r->>'code' <> 'ETAPA_INVALIDA' THEN RAISE EXCEPTION 'etapa nula: %', r; END IF;
  IF (SELECT stage FROM public.crm_deals WHERE id = v_id) <> 'negotiation' THEN
    RAISE EXCEPTION 'etapa mudou com entrada invalida';
  END IF;

  SET LOCAL test.uid = '';
  r := (SELECT public.fn_update_crm_deal_stage(v_id, 'won'));
  IF r->>'code' <> 'NAO_AUTENTICADO' THEN RAISE EXCEPTION 'anonimo moveu: %', r; END IF;
END $$;

\echo '12. admin move negocio de terceiro e dono do orcamento move o proprio'
SET test.uid = '33333333-3333-3333-3333-333333333333';
DO $$
DECLARE r jsonb; v_id uuid;
BEGIN
  INSERT INTO public.quote_items (quote_id, product_name, quantity, unit_price, subtotal)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000002', 'Squeeze', 3, 100.00, 300.00);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000002', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'admin nao enviou: %', r; END IF;
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  r := public.fn_update_crm_deal_stage(v_id, 'qualified');
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'stage' <> 'qualified' THEN RAISE EXCEPTION 'admin nao moveu: %', r; END IF;
END $$;

SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb; v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000002';
  r := public.fn_update_crm_deal_stage(v_id, 'proposal_sent');
  IF (r->>'ok')::boolean IS NOT TRUE OR r->>'stage' <> 'proposal_sent' THEN
    RAISE EXCEPTION 'dono do orcamento nao moveu o proprio negocio: %', r;
  END IF;
END $$;

\echo '13. ACLs, constraint de stage_source e escrita apenas pela RPC'
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.fn_update_crm_deal_stage(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon com EXECUTE em fn_update_crm_deal_stage';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.fn_update_crm_deal_stage(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated sem EXECUTE em fn_update_crm_deal_stage';
  END IF;
  IF has_table_privilege('authenticated', 'public.crm_deals', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated com UPDATE direto em crm_deals';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'crm_deals' AND column_name = 'stage_source' AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'coluna crm_deals.stage_source ausente ou anulavel';
  END IF;
  BEGIN
    INSERT INTO public.crm_deals (quote_id, title, stage_source)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000002', 'x', 'foo');
    RAISE EXCEPTION 'constraint de stage_source aceitou valor invalido';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END $$;

\echo '14. soft-delete: coluna/índice existem, RLS esconde o negócio deletado e a RPC nao move'
DO $$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'crm_deals' AND column_name = 'deleted_at'
       AND data_type = 'timestamp with time zone' AND is_nullable = 'YES'
  ) THEN
    RAISE EXCEPTION 'coluna crm_deals.deleted_at ausente ou fora do tipo/nullable esperado';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = 'crm_deals_ativos_idx'
  ) THEN
    RAISE EXCEPTION 'indice parcial crm_deals_ativos_idx ausente';
  END IF;
  SELECT id INTO v_id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  UPDATE public.crm_deals SET deleted_at = now() WHERE id = v_id;
  PERFORM set_config('test.deal_id', v_id::text, false);
END $$;

SET test.uid = '11111111-1111-1111-1111-111111111111';
SET ROLE authenticated;
DO $$
DECLARE v_id uuid := current_setting('test.deal_id')::uuid; v_count integer;
BEGIN
  -- a RLS do vendedor precisa esconder o negocio soft-deletado e seus itens
  SELECT count(*) INTO v_count FROM public.crm_deals
   WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS deveria esconder negocio soft-deletado do vendedor (viu %)', v_count;
  END IF;
  SELECT count(*) INTO v_count FROM public.crm_deal_items WHERE deal_id = v_id;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'itens do negocio soft-deletado continuam visiveis (%)', v_count;
  END IF;
  IF public.fn_update_crm_deal_stage(v_id, 'won')->>'code' <> 'NAO_ENCONTRADO' THEN
    RAISE EXCEPTION 'RPC moveu negocio soft-deletado';
  END IF;
END $$;
RESET ROLE;

\echo '15. reenvio explicito do orcamento reviva o negocio soft-deletado'
SET test.uid = '11111111-1111-1111-1111-111111111111';
SET ROLE authenticated;
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'reenvio nao revivou: %', r; END IF;
END $$;
RESET ROLE;
DO $$
DECLARE v_deal public.crm_deals%ROWTYPE;
BEGIN
  SELECT * INTO v_deal FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  IF v_deal.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'reenvio explicito deveria limpar deleted_at';
  END IF;
  IF v_deal.stage <> 'negotiation' OR v_deal.status <> 'open' OR v_deal.stage_source <> 'quote' THEN
    RAISE EXCEPTION 'reenvio apos reviver deveria voltar a etapa do orcamento: % / % / %',
      v_deal.stage, v_deal.status, v_deal.stage_source;
  END IF;
END $$;

\echo 'TODAS AS CHECAGENS PASSARAM'