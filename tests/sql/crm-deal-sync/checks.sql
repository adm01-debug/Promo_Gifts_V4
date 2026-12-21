-- Checagens do envio do orcamento ao CRM interno (substituto do Bitrix24).
\set ON_ERROR_STOP on
SET search_path = public, pg_temp;

\echo '1. vendedor dono envia o orcamento (cria negocio)'
SET test.uid = '11111111-1111-1111-1111-111111111111';
DO $$
DECLARE r jsonb; v_title text;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', 'https://x.test/p.pdf');
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'envio falhou: %', r; END IF;
  IF r->>'deal_id' IS NULL THEN RAISE EXCEPTION 'sem deal_id: %', r; END IF;
  IF r->>'stage' <> 'proposal_sent' AND r->>'stage' <> 'new' THEN
    RAISE EXCEPTION 'stage inesperado para status pending: %', r->>'stage';
  END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'esperava 1 negocio'; END IF;
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN RAISE EXCEPTION 'esperava 2 itens'; END IF;
  IF (SELECT crm_deal_id FROM public.quotes WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001') IS NULL THEN
    RAISE EXCEPTION 'quotes.crm_deal_id nao gravado';
  END IF;
  IF (SELECT amount FROM public.crm_deals) <> 1500.00 THEN RAISE EXCEPTION 'valor errado'; END IF;
  v_title := 'Or' || chr(231) || 'amento ORC-1001 ' || chr(8212) || ' Acme Brindes';
  IF (SELECT title FROM public.crm_deals) <> v_title THEN
    RAISE EXCEPTION 'titulo errado: %', (SELECT title FROM public.crm_deals);
  END IF;
END $$;

\echo '2. reenvio e idempotente (mesmo negocio, sem duplicar item)'
DO $$
DECLARE r jsonb; d1 uuid; d2 uuid;
BEGIN
  d1 := (SELECT id FROM public.crm_deals LIMIT 1);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  d2 := (r->>'deal_id')::uuid;
  IF d1 <> d2 THEN RAISE EXCEPTION 'criou negocio novo no reenvio'; END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'duplicou negocio'; END IF;
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN RAISE EXCEPTION 'duplicou itens'; END IF;
END $$;

\echo '3. reenvio reflete item removido e novo item'
DO $$
DECLARE r jsonb;
BEGIN
  DELETE FROM public.quote_items
   WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001' AND product_sku = 'CAM-02';
  INSERT INTO public.quote_items (quote_id, product_name, product_sku, quantity, unit_price, subtotal)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'Bone verde', 'BON-03', 5, 30.00, 150.00);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN
    RAISE EXCEPTION 'itens deveriam ser 2, sao %', (SELECT count(*) FROM public.crm_deal_items);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crm_deal_items WHERE product_sku = 'BON-03') THEN
    RAISE EXCEPTION 'item novo nao entrou';
  END IF;
  IF EXISTS (SELECT 1 FROM public.crm_deal_items WHERE product_sku = 'CAM-02') THEN
    RAISE EXCEPTION 'item removido continuou no negocio';
  END IF;
END $$;

\echo '4. stage acompanha o status (approved -> won / draft -> open)'
DO $$
DECLARE r jsonb;
BEGIN
  UPDATE public.quotes SET status = 'approved' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF r->>'stage' <> 'won' THEN RAISE EXCEPTION 'approved deveria virar won: %', r; END IF;
  IF (SELECT closed_at FROM public.crm_deals) IS NULL THEN RAISE EXCEPTION 'closed_at vazio'; END IF;

  UPDATE public.quotes SET status = 'draft' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF r->>'status' <> 'open' THEN RAISE EXCEPTION 'volta para open deveria limpar fechamento: %', r; END IF;
  IF (SELECT closed_at FROM public.crm_deals) IS NOT NULL THEN RAISE EXCEPTION 'closed_at deveria limpar'; END IF;
END $$;

\echo '5. vendedor intruso e barrado'
SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb;
BEGIN
  RAISE NOTICE 'pgsql=% isfunc=% fnuid=%', version(), (SELECT count(*) FROM pg_proc WHERE proname='is_admin_or_above'), public.is_admin_or_above('33333333-3333-3333-3333-333333333333');
  RAISE NOTICE 'uid=% cfg=% seller=% admin=% coord=% sup=% roles=%', auth.uid(), current_setting('test.uid', true), (SELECT seller_id FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001'), public.is_admin_or_above(auth.uid()), public.is_coord_or_above(auth.uid()), public.is_supervisor_or_above(auth.uid()), (SELECT role FROM public.profiles WHERE id=auth.uid());
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT FALSE OR r->>'code' <> 'SEM_PERMISSAO' THEN
    RAISE EXCEPTION 'intruso passou: % deal_created_by=% def_has_perm=%', r, (SELECT created_by FROM public.crm_deals ORDER BY created_at DESC LIMIT 1), (SELECT position('SEM_PERMISSAO' in pg_get_functiondef('public.fn_sync_quote_to_crm(uuid,text)'::regprocedure)) > 0);
  END IF;
END $$;

\echo '6. orcamento sem itens e recusado'
SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000002', NULL);
  IF r->>'code' <> 'SEM_ITENS' THEN RAISE EXCEPTION 'deveria barrar sem itens: %', r; END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'criou negocio sem itens'; END IF;
END $$;

\echo '7. orcamento inexistente e sessao anonima'
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm(gen_random_uuid(), NULL);
  IF r->>'code' <> 'NAO_ENCONTRADO' THEN RAISE EXCEPTION 'deveria ser NAO_ENCONTRADO: %', r; END IF;
  SET LOCAL test.uid = '';
  r := (SELECT public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL));
  IF r->>'code' <> 'NAO_AUTENTICADO' THEN RAISE EXCEPTION 'anonimo deveria ser barrado: %', r; END IF;
END $$;

\echo '8. admin envia orcamento de terceiro'
SET test.uid = '33333333-3333-3333-3333-333333333333';
DO $$
DECLARE r jsonb;
BEGIN
  INSERT INTO public.quote_items (quote_id, product_name, quantity, unit_price, subtotal)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000002', 'Squeeze', 3, 100.00, 300.00);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000002', NULL);
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'admin barrado: %', r; END IF;
  IF (SELECT deal_number FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000002') IS NULL THEN
    RAISE EXCEPTION 'deal_number vazio';
  END IF;
END $$;

\echo '9. anon nao le nem escreve direto; authenticated nao escreve direto'
DO $$
BEGIN
  IF has_table_privilege('anon', 'public.crm_deals', 'SELECT') THEN
    RAISE EXCEPTION 'anon tem SELECT em crm_deals';
  END IF;
  IF has_table_privilege('authenticated', 'public.crm_deals', 'INSERT') THEN
    RAISE EXCEPTION 'authenticated tem INSERT direto em crm_deals';
  END IF;
  IF has_table_privilege('authenticated', 'public.crm_deal_items', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated tem UPDATE direto em crm_deal_items';
  END IF;
  IF NOT has_function_privilege('authenticated',
       'public.fn_sync_quote_to_crm(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated sem EXECUTE na RPC';
  END IF;
  IF has_function_privilege('anon', 'public.fn_sync_quote_to_crm(uuid, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon com EXECUTE na RPC';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.crm_deals'::regclass) THEN
    RAISE EXCEPTION 'crm_deals sem RLS';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.crm_deal_items'::regclass) THEN
    RAISE EXCEPTION 'crm_deal_items sem RLS';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'crm_deals' AND cmd = 'SELECT') THEN
    RAISE EXCEPTION 'crm_deals sem policy de SELECT';
  END IF;
END $$;

\echo '10. legado do Bitrix nao e apagado'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'quotes' AND column_name = 'bitrix_deal_id') THEN
    RAISE EXCEPTION 'coluna legada bitrix_deal_id sumiu';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'quote_items' AND column_name = 'bitrix_product_id') THEN
    RAISE EXCEPTION 'coluna legada bitrix_product_id sumiu';
  END IF;
END $$;

\echo '11. cascade: apagar o orcamento apaga negocio e itens'
DO $$
DECLARE v_deal uuid;
BEGIN
  v_deal := (SELECT id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000002');
  DELETE FROM public.quotes WHERE id = 'aaaaaaaa-0000-0000-0000-000000000002';
  IF EXISTS (SELECT 1 FROM public.crm_deals WHERE id = v_deal) THEN
    RAISE EXCEPTION 'negocio ficou orfao';
  END IF;
  IF EXISTS (SELECT 1 FROM public.crm_deal_items WHERE deal_id = v_deal) THEN
    RAISE EXCEPTION 'itens ficaram orfaos';
  END IF;
END $$;

\echo 'TODAS AS CHECAGENS PASSARAM'