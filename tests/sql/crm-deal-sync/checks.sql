-- Checagens do envio do or?amento ao CRM interno.
\set ON_ERROR_STOP on
SET search_path = public, pg_temp;

\echo '1. vendedor dono envia o or?amento (cria neg?cio)'
SET test.uid = '11111111-1111-1111-1111-111111111111';
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', 'https://x.test/p.pdf');
  IF (r->>'ok')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'envio falhou: %', r; END IF;
  IF r->>'deal_id' IS NULL THEN RAISE EXCEPTION 'sem deal_id: %', r; END IF;
  IF r->>'stage' <> 'proposal_sent' AND r->>'stage' <> 'new' THEN
    RAISE EXCEPTION 'stage inesperado para status pending: %', r->>'stage';
  END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'esperava 1 neg?cio'; END IF;
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN RAISE EXCEPTION 'esperava 2 itens'; END IF;
  IF (SELECT crm_deal_id FROM public.quotes WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001') IS NULL THEN
    RAISE EXCEPTION 'quotes.crm_deal_id nao gravado';
  END IF;
  IF (SELECT amount FROM public.crm_deals) <> 1500.00 THEN RAISE EXCEPTION 'valor errado'; END IF;
  IF (SELECT title FROM public.crm_deals) <> 'Or?amento ORC-1001 ? Acme Brindes' THEN
    RAISE EXCEPTION 'titulo errado: %', (SELECT title FROM public.crm_deals);
  END IF;
END $$;

\echo '2. reenvio ? idempotente (mesmo neg?cio, sem duplicar item)'
DO $$
DECLARE r jsonb; d1 uuid; d2 uuid;
BEGIN
  d1 := (SELECT id FROM public.crm_deals LIMIT 1);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  d2 := (r->>'deal_id')::uuid;
  IF d1 <> d2 THEN RAISE EXCEPTION 'criou neg?cio novo no reenvio'; END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'duplicou neg?cio'; END IF;
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN RAISE EXCEPTION 'duplicou itens'; END IF;
END $$;

\echo '3. reenvio reflete item removido e novo item'
DO $$
DECLARE r jsonb;
BEGIN
  DELETE FROM public.quote_items
   WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000001' AND product_sku = 'CAM-02';
  INSERT INTO public.quote_items (quote_id, product_name, product_sku, quantity, unit_price, subtotal)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'Bon? verde', 'BON-03', 5, 30.00, 150.00);
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (SELECT count(*) FROM public.crm_deal_items) <> 2 THEN
    RAISE EXCEPTION 'itens deveriam ser 2, s?o %', (SELECT count(*) FROM public.crm_deal_items);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crm_deal_items WHERE product_sku = 'BON-03') THEN
    RAISE EXCEPTION 'item novo nao entrou';
  END IF;
  IF EXISTS (SELECT 1 FROM public.crm_deal_items WHERE product_sku = 'CAM-02') THEN
    RAISE EXCEPTION 'item removido continuou no neg?cio';
  END IF;
END $$;

\echo '4. stage acompanha o status (approved -> won / lost -> lost)'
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

\echo '5. vendedor intruso ? barrado'
SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb;
BEGIN
  RAISE EXCEPTION 'DBG uid=% seller=% roles=%/%/%', auth.uid(), (SELECT seller_id FROM public.quotes WHERE id='aaaaaaaa-0000-0000-0000-000000000001'), public.is_admin_or_above(auth.uid()), public.is_coord_or_above(auth.uid()), public.is_supervisor_or_above(auth.uid());
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL);
  IF (r->>'ok')::boolean IS NOT FALSE OR r->>'code' <> 'SEM_PERMISSAO' THEN
    RAISE EXCEPTION 'intruso passou: %', r;
  END IF;
END $$;

\echo '6. or?amento sem itens ? recusado'
SET test.uid = '22222222-2222-2222-2222-222222222222';
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000002', NULL);
  IF r->>'code' <> 'SEM_ITENS' THEN RAISE EXCEPTION 'deveria barrar sem itens: %', r; END IF;
  IF (SELECT count(*) FROM public.crm_deals) <> 1 THEN RAISE EXCEPTION 'criou neg?cio sem itens'; END IF;
END $$;

\echo '7. or?amento inexistente e sess?o an?nima'
DO $$
DECLARE r jsonb;
BEGIN
  r := public.fn_sync_quote_to_crm(gen_random_uuid(), NULL);
  IF r->>'code' <> 'NAO_ENCONTRADO' THEN RAISE EXCEPTION 'deveria ser NAO_ENCONTRADO: %', r; END IF;
  SET LOCAL test.uid = '';
  r := (SELECT public.fn_sync_quote_to_crm('aaaaaaaa-0000-0000-0000-000000000001', NULL));
  IF r->>'code' <> 'NAO_AUTENTICADO' THEN RAISE EXCEPTION 'anonimo deveria ser barrado: %', r; END IF;
END $$;

\echo '8. admin envia or?amento de terceiro'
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

\echo '9. anon n?o l? nem escreve direto; authenticated n?o escreve direto'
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
  IF relrowsecurity IS NOT TRUE THEN
    RAISE EXCEPTION 'crm_deals sem RLS';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.crm_deal_items'::regclass) THEN
    RAISE EXCEPTION 'crm_deal_items sem RLS';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'crm_deals' AND cmd = 'SELECT') THEN
    RAISE EXCEPTION 'crm_deals sem policy de SELECT';
  END IF;
END $$;

\echo '10. regras de neg?cio ficam intactas (Bitrix n?o ? apagado)'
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

\echo '11. cascade: apagar o or?amento apaga neg?cio e itens'
DO $$
DECLARE v_deal uuid;
BEGIN
  v_deal := (SELECT id FROM public.crm_deals WHERE quote_id = 'aaaaaaaa-0000-0000-0000-000000000002');
  DELETE FROM public.quotes WHERE id = 'aaaaaaaa-0000-0000-0000-000000000002';
  IF EXISTS (SELECT 1 FROM public.crm_deals WHERE id = v_deal) THEN
    RAISE EXCEPTION 'neg?cio ficou ?rf?o';
  END IF;
  IF EXISTS (SELECT 1 FROM public.crm_deal_items WHERE deal_id = v_deal) THEN
    RAISE EXCEPTION 'itens ficaram ?rf?os';
  END IF;
END $$;

\echo 'TODAS AS CHECAGENS PASSARAM'
