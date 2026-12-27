-- Cenario 9 (Bloco 0.1 do plano Medallion): estoque SPOT flui so por Bronze -> Prata -> Ouro.
-- Prova: (a) o estoque recem-importado NAO e sobrescrito pelo Bronze velho (ping-pong da #4896);
--        (b) a Prata recebe estoque e as 6 janelas de reposicao (datas passadas ficam na Bronze/Prata);
--        (c) Ouro (VSS e product_variants) so recebe datas futuras; color_swatches acompanha o estoque;
--        (d) 2a execucao seguida = 0 linhas alteradas e valores preservados;
--        (e) 0 linhas novas em supplier_products_raw_history e 0 travas falsas em products.locked_fields;
--        (f) data malformada e Quantity ilegivel nao derrubam o lote; (g) ACL das funcoes internas.
-- Autossuficiente: cria a propria fixture (fornecedor SPOT, 2 produtos, 3 variantes + 1 SKU so no Bronze) dentro de
-- BEGIN ... ROLLBACK. Saida no formato da bateria: STATUS|fornecedor|cenario|detalhe.
-- Pre-requisito: a migration 20261220130000 aplicada (ou passada em APLICAR do run.sh).
BEGIN;
SET LOCAL client_min_messages = warning;

CREATE TEMP TABLE _res (n serial, fornecedor text NOT NULL, cenario text NOT NULL, status text NOT NULL CHECK (status IN ('PASS','FAIL','SKIP')), detalhe text);
CREATE FUNCTION pg_temp.rpt(p_cen text, p_ok boolean, p_det text DEFAULT '') RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('Spot', p_cen, CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, COALESCE(p_det, ''));
$$;
CREATE FUNCTION pg_temp.skip(p_cen text, p_motivo text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO _res(fornecedor, cenario, status, detalhe) VALUES ('Spot', p_cen, 'SKIP', p_motivo);
$$;

CREATE TEMP TABLE _fx (k text PRIMARY KEY, v text);
DO $fx$
DECLARE
  v_sid CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_org uuid; v_cat uuid; v_grp uuid; v_cor uuid; v_p1 uuid; v_p2 uuid;
  v_va uuid; v_vb uuid; v_vc uuid; v_ra uuid; v_rb uuid; v_rc uuid; v_rd uuid;
BEGIN
  v_org := '5db5aee1-064b-4ef4-9193-345dcd8274ea';   -- organizacao padrao do catalogo
  INSERT INTO public.organizations(id, name, slug) VALUES (v_org, 'ZZM org', 'zzm-org') ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.suppliers(id, name, code) VALUES (v_sid, 'Stricker ZZM', 'STRICKER') ON CONFLICT (id) DO NOTHING;
  SELECT id INTO v_cat FROM public.categories ORDER BY created_at LIMIT 1;
  IF v_cat IS NULL THEN INSERT INTO public.categories(name, slug) VALUES ('ZZM cat', 'zzm-cat') RETURNING id INTO v_cat; END IF;
  SELECT id INTO v_grp FROM public.color_groups ORDER BY created_at LIMIT 1;
  IF v_grp IS NULL THEN INSERT INTO public.color_groups(organization_id, name, slug) VALUES (v_org, 'ZZM grp', 'zzm-grp') RETURNING id INTO v_grp; END IF;
  SELECT id INTO v_cor FROM public.color_variations ORDER BY created_at LIMIT 1;
  IF v_cor IS NULL THEN
    INSERT INTO public.color_variations(organization_id, group_id, color_group_id, name, slug, hex_code)
    VALUES (v_org, v_grp, v_grp, 'ZZM azul', 'zzm-azul', '#0000FF') RETURNING id INTO v_cor;
  END IF;

  INSERT INTO public.products(name, sku, category_id, supplier_id, sku_promo, organization_id, is_active)
  VALUES ('ZZM Produto 1', 'ZZM-P1', v_cat, v_sid, 'ZZM-P1', v_org, true) RETURNING id INTO v_p1;
  INSERT INTO public.products(name, sku, category_id, supplier_id, sku_promo, organization_id, is_active)
  VALUES ('ZZM Produto 2', 'ZZM-P2', v_cat, v_sid, 'ZZM-P2', v_org, true) RETURNING id INTO v_p2;
  INSERT INTO public.product_variants(product_id, sku, name, attributes, supplier_sku, is_active, stock_quantity, color_id)
  VALUES (v_p1, 'ZZM-A', 'A', '{}', 'ZZM-A', true, 5, v_cor) RETURNING id INTO v_va;
  INSERT INTO public.product_variants(product_id, sku, name, attributes, supplier_sku, is_active, stock_quantity, color_id)
  VALUES (v_p1, 'ZZM-B', 'B', '{}', 'ZZM-B', true, 6, v_cor) RETURNING id INTO v_vb;
  INSERT INTO public.product_variants(product_id, sku, name, attributes, supplier_sku, is_active, stock_quantity, color_id)
  VALUES (v_p2, 'ZZM-C', 'C', '{}', 'ZZM-C', true, 7, v_cor) RETURNING id INTO v_vc;

  -- Bronze com estoque VELHO (2 dias) e tudo "processed"
  INSERT INTO public.supplier_products_raw(supplier_id, supplier_reference, supplier_sku, raw_data, content_hash, stock_data, stock_hash, stock_status, stock_synced_at, product_id, variant_id, status)
  VALUES (v_sid, 'ZZM-A', 'ZZM-A', '{"Name":"A"}', 'h-a', jsonb_build_object('Quantity', 5, 'NextQuantity1', 9, 'NextDate1', (CURRENT_DATE + 3)::text), 'old-a', 'processed', now() - interval '2 days', v_p1, v_va, 'processed') RETURNING id INTO v_ra;
  INSERT INTO public.supplier_products_raw(supplier_id, supplier_reference, supplier_sku, raw_data, content_hash, stock_data, stock_hash, stock_status, stock_synced_at, product_id, variant_id, status)
  VALUES (v_sid, 'ZZM-B', 'ZZM-B', '{"Name":"B"}', 'h-b', jsonb_build_object('Quantity', 6), 'old-b', 'processed', now() - interval '2 days', v_p1, v_vb, 'processed') RETURNING id INTO v_rb;
  INSERT INTO public.supplier_products_raw(supplier_id, supplier_reference, supplier_sku, raw_data, content_hash, stock_data, stock_hash, stock_status, stock_synced_at, product_id, variant_id, status)
  VALUES (v_sid, 'ZZM-C', 'ZZM-C', '{"Name":"C"}', 'h-c', jsonb_build_object('Quantity', 7), 'old-c', 'processed', now() - interval '2 days', v_p2, v_vc, 'processed') RETURNING id INTO v_rc;
  INSERT INTO public.supplier_products_raw(supplier_id, supplier_reference, supplier_sku, raw_data, content_hash, stock_data, stock_hash, stock_status, stock_synced_at, status)
  VALUES (v_sid, 'ZZM-D', 'ZZM-D', '{"Name":"D"}', 'h-d', jsonb_build_object('Quantity', 11), 'old-d', 'processed', now() - interval '2 days', 'processed') RETURNING id INTO v_rd;

  INSERT INTO public.produtos_padronizacao_variantes(supplier_id, parent_reference, variant_reference, sku, supplier_sku, raw_id, variant_id, stock_quantity, next_quantity_1, next_date_1, is_active)
  VALUES (v_sid, 'ZZM-P1', 'ZZM-A', 'ZZM-A', 'ZZM-A', v_ra, v_va, 5, 9, CURRENT_DATE + 3, true);
  INSERT INTO public.produtos_padronizacao_variantes(supplier_id, parent_reference, variant_reference, sku, supplier_sku, raw_id, variant_id, stock_quantity, is_active)
  VALUES (v_sid, 'ZZM-P1', 'ZZM-B', 'ZZM-B', 'ZZM-B', v_rb, v_vb, 6, true);
  INSERT INTO public.produtos_padronizacao_variantes(supplier_id, parent_reference, variant_reference, sku, supplier_sku, raw_id, variant_id, stock_quantity, is_active)
  VALUES (v_sid, 'ZZM-P2', 'ZZM-C', 'ZZM-C', 'ZZM-C', v_rc, v_vc, 7, true);

  INSERT INTO public.variant_supplier_sources(organization_id, variant_id, supplier_id, supplier_sku, quantity, stock_main_warehouse, is_active, source, last_synced_at, next_quantity_1, next_date_1)
  VALUES (v_org, v_va, v_sid, 'ZZM-A', 5, 5, true, 'bronze_spot', now() - interval '2 days', 9, CURRENT_DATE + 3);
  INSERT INTO public.variant_supplier_sources(organization_id, variant_id, supplier_id, supplier_sku, quantity, stock_main_warehouse, is_active, source, last_synced_at)
  VALUES (v_org, v_vb, v_sid, 'ZZM-B', 6, 6, true, 'bronze_spot', now() - interval '2 days');
  INSERT INTO public.variant_supplier_sources(organization_id, variant_id, supplier_id, supplier_sku, quantity, stock_main_warehouse, is_active, source, last_synced_at)
  VALUES (v_org, v_vc, v_sid, 'ZZM-C', 7, 7, true, 'bronze_spot', now() - interval '2 days');

  UPDATE public.products SET color_swatches = public.fn_rebuild_color_swatches(id) WHERE id IN (v_p1, v_p2);
  INSERT INTO _fx VALUES ('p1', v_p1::text), ('p2', v_p2::text), ('va', v_va::text), ('vb', v_vb::text), ('vc', v_vc::text);
END
$fx$;

CREATE TEMP TABLE _base AS
  SELECT (SELECT count(*) FROM public.supplier_products_raw_history WHERE raw_id IN (SELECT id FROM public.supplier_products_raw WHERE supplier_sku LIKE 'ZZM-%')) AS hist,
         (SELECT count(*) FROM public.product_edit_audit WHERE product_id IN (SELECT v::uuid FROM _fx WHERE k IN ('p1','p2'))) AS aud,
         (SELECT count(*) FROM public.supplier_products_raw WHERE supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0') AS spr;

DO $teste$
DECLARE
  v_fut date := CURRENT_DATE + 10;
  v_pay jsonb; v_i jsonb; v_s1 jsonb; v_s2 jsonb; v_r record; v_ok boolean; v_n int;
  v_p1 uuid; v_p2 uuid; v_va uuid; v_vb uuid; v_vc uuid;
  v_snap1 text; v_snap2 text; v_msg text;
BEGIN
  SELECT v::uuid INTO v_p1 FROM _fx WHERE k = 'p1';  SELECT v::uuid INTO v_p2 FROM _fx WHERE k = 'p2';
  SELECT v::uuid INTO v_va FROM _fx WHERE k = 'va';  SELECT v::uuid INTO v_vb FROM _fx WHERE k = 'vb';
  SELECT v::uuid INTO v_vc FROM _fx WHERE k = 'vc';

  IF to_regprocedure('public.fn_spot_ingest_stocks_to_bronze(jsonb)') IS NULL THEN
    PERFORM pg_temp.rpt('9.0 migration 20261220130000 aplicada', false, 'fn_spot_ingest_stocks_to_bronze nao existe: aplique a migration (APLICAR=...)');
    RETURN;
  END IF;

  -- 9.1 guard de 6h continua valendo: Bronze velho e sem ingestao nova = excecao (nao regrava nada)
  BEGIN
    PERFORM public.fn_spot_stock_fast_sync();
    PERFORM pg_temp.rpt('9.1 guard 6h com Bronze velho recusa', false, 'nao levantou excecao');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    PERFORM pg_temp.rpt('9.1 guard 6h com Bronze velho recusa', true, 'P0001');
  END;

  -- payload: A data futura; B data passada + data impossivel + vazio; C zero; X nao existe no Bronze
  v_pay := jsonb_build_array(
    jsonb_build_object('Sku','ZZM-A','Quantity',100,'NextQuantity1',50,'NextDate1',v_fut::text),
    jsonb_build_object('Sku','ZZM-B','Quantity',20,'NextQuantity1',30,'NextDate1','2025-01-01','NextQuantity2',7,'NextDate2','2026-02-31','NextQuantity3',4,'NextDate3',''),
    jsonb_build_object('Sku','ZZM-C','Quantity',0),
    jsonb_build_object('Sku','ZZM-X','Quantity',999));

  -- 9.2 ingestao Bronze
  v_s1 := public.fn_spot_ingest_stocks_to_bronze(v_pay);
  PERFORM pg_temp.rpt('9.2 Bronze recebe o payload (3 linhas, 1 SKU inexistente)',
    (v_s1->>'bronze_updated')::int = 3 AND (v_s1->>'bronze_changed')::int = 3 AND (v_s1->>'skus_not_in_bronze')::int = 1, v_s1::text);
  PERFORM pg_temp.rpt('9.2b SKU inexistente nao cria linha no Bronze',
    (SELECT count(*) FROM public.supplier_products_raw WHERE supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0') = (SELECT spr FROM _base), '');
  PERFORM pg_temp.rpt('9.2c stock_data novo no Bronze; SKU fora do payload intacto',
    (SELECT string_agg(supplier_sku || '=' || (stock_data->>'Quantity'), ',' ORDER BY supplier_sku) FROM public.supplier_products_raw WHERE supplier_sku LIKE 'ZZM-%') = 'ZZM-A=100,ZZM-B=20,ZZM-C=0,ZZM-D=11', '');
  PERFORM pg_temp.rpt('9.2d Bronze pendente ate o fast_sync',
    (SELECT count(*) FROM public.supplier_products_raw WHERE supplier_sku IN ('ZZM-A','ZZM-B','ZZM-C') AND stock_status = 'pending') = 3, '');

  -- 9.3 fast_sync (Bronze -> Prata -> Ouro)
  v_s1 := public.fn_spot_stock_fast_sync();
  PERFORM pg_temp.rpt('9.3 fast_sync propaga o estoque novo ao Ouro (sem voltar ao velho)',
    (SELECT string_agg(sku || '=' || stock_quantity, ',' ORDER BY sku) FROM public.product_variants WHERE sku LIKE 'ZZM-%') = 'ZZM-A=100,ZZM-B=20,ZZM-C=0'
    AND (SELECT string_agg(supplier_sku || '=' || quantity, ',' ORDER BY supplier_sku) FROM public.variant_supplier_sources WHERE supplier_sku LIKE 'ZZM-%') = 'ZZM-A=100,ZZM-B=20,ZZM-C=0',
    v_s1::text);

  PERFORM pg_temp.rpt('9.4 Prata guarda estoque e janelas (data passada preservada; data impossivel/vazia = NULL)',
    (SELECT stock_quantity = 100 AND next_quantity_1 = 50 AND next_date_1 = v_fut AND stock_synced_at IS NOT NULL FROM public.produtos_padronizacao_variantes WHERE sku = 'ZZM-A')
    AND (SELECT stock_quantity = 20 AND next_quantity_1 = 30 AND next_date_1 = DATE '2025-01-01' AND next_date_2 IS NULL AND next_date_3 IS NULL FROM public.produtos_padronizacao_variantes WHERE sku = 'ZZM-B')
    AND (SELECT stock_quantity = 0 FROM public.produtos_padronizacao_variantes WHERE sku = 'ZZM-C'), '');

  PERFORM pg_temp.rpt('9.5 Ouro (VSS e product_variants): data futura entra, data passada vira NULL',
    (SELECT next_quantity_1 = 50 AND next_date_1 = v_fut FROM public.variant_supplier_sources WHERE supplier_sku = 'ZZM-A')
    AND (SELECT next_date_1 IS NULL AND next_quantity_1 IS NULL FROM public.variant_supplier_sources WHERE supplier_sku = 'ZZM-B')
    AND (SELECT next_quantity_1 = 50 AND next_date_1 = v_fut FROM public.product_variants WHERE sku = 'ZZM-A')
    AND (SELECT next_date_1 IS NULL AND next_quantity_1 IS NULL FROM public.product_variants WHERE sku = 'ZZM-B'), '');

  PERFORM pg_temp.rpt('9.6 Bronze fechado (processed) e source/stock_synced_at no VSS',
    (SELECT count(*) FROM public.supplier_products_raw WHERE supplier_sku IN ('ZZM-A','ZZM-B','ZZM-C') AND stock_status = 'processed' AND stock_processed_at IS NOT NULL) = 3
    AND (SELECT bool_and(source = 'silver_spot' AND stock_synced_at IS NOT NULL) FROM public.variant_supplier_sources WHERE supplier_sku LIKE 'ZZM-%'), '');

  PERFORM pg_temp.rpt('9.7 color_swatches reflete o estoque novo na hora',
    (SELECT (SELECT sum((e->>'stock_quantity')::int) FROM jsonb_array_elements(color_swatches) e) = 120 FROM public.products WHERE id = v_p1)
    AND (SELECT (SELECT sum((e->>'stock_quantity')::int) FROM jsonb_array_elements(color_swatches) e) = 0 FROM public.products WHERE id = v_p2)
    AND (SELECT stock_quantity = 120 AND NOT is_stockout FROM public.products WHERE id = v_p1)
    AND (SELECT stock_quantity = 0 AND is_stockout FROM public.products WHERE id = v_p2), '');

  -- 9.8 segunda execucao seguida: 0 alteracoes e valores preservados
  SELECT md5(string_agg(t, '|' ORDER BY t)) INTO v_snap1 FROM (
    SELECT 'pv:' || sku || ':' || stock_quantity || ':' || COALESCE(next_date_1::text, '-') AS t FROM public.product_variants WHERE sku LIKE 'ZZM-%'
    UNION ALL SELECT 'vss:' || supplier_sku || ':' || quantity || ':' || COALESCE(next_date_1::text, '-') || ':' || last_synced_at::text FROM public.variant_supplier_sources WHERE supplier_sku LIKE 'ZZM-%'
    UNION ALL SELECT 'ppv:' || sku || ':' || stock_quantity || ':' || stock_synced_at::text FROM public.produtos_padronizacao_variantes WHERE sku LIKE 'ZZM-%'
    UNION ALL SELECT 'sw:' || id || ':' || color_swatches::text FROM public.products WHERE id IN (v_p1, v_p2)) x;
  v_s2 := public.fn_spot_stock_fast_sync();
  SELECT md5(string_agg(t, '|' ORDER BY t)) INTO v_snap2 FROM (
    SELECT 'pv:' || sku || ':' || stock_quantity || ':' || COALESCE(next_date_1::text, '-') AS t FROM public.product_variants WHERE sku LIKE 'ZZM-%'
    UNION ALL SELECT 'vss:' || supplier_sku || ':' || quantity || ':' || COALESCE(next_date_1::text, '-') || ':' || last_synced_at::text FROM public.variant_supplier_sources WHERE supplier_sku LIKE 'ZZM-%'
    UNION ALL SELECT 'ppv:' || sku || ':' || stock_quantity || ':' || stock_synced_at::text FROM public.produtos_padronizacao_variantes WHERE sku LIKE 'ZZM-%'
    UNION ALL SELECT 'sw:' || id || ':' || color_swatches::text FROM public.products WHERE id IN (v_p1, v_p2)) x;
  PERFORM pg_temp.rpt('9.8 2a execucao do fast_sync: 0 linhas alteradas e valores preservados',
    (v_s2->>'prata_updated')::int = 0 AND (v_s2->>'vss_updated')::int = 0 AND (v_s2->>'variants_updated')::int = 0
    AND (v_s2->>'swatches_rebuilt')::int = 0 AND (v_s2->>'stockout_corrected')::int = 0 AND (v_s2->>'bronze_closed')::int = 0
    AND v_snap1 = v_snap2, v_s2::text);

  -- 9.9 reingestao do mesmo payload: Bronze igual (nada pendente), Ouro intacto
  v_s1 := public.fn_spot_ingest_stocks_to_bronze(v_pay);
  v_s2 := public.fn_spot_stock_fast_sync();
  PERFORM pg_temp.rpt('9.9 reenvio do mesmo payload nao muda nada alem do carimbo',
    (v_s1->>'bronze_changed')::int = 0 AND (v_s2->>'prata_updated')::int = 0 AND (v_s2->>'vss_updated')::int = 0
    AND (v_s2->>'variants_updated')::int = 0 AND (v_s2->>'bronze_closed')::int = 0
    AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-A') = 100, v_s1::text);

  -- 9.10 Quantity ilegivel nao zera estoque; data malformada nao derruba o lote
  v_s1 := public.fn_spot_ingest_stocks_to_bronze(jsonb_build_array(
    jsonb_build_object('Sku','ZZM-A','Quantity','abc'),
    jsonb_build_object('Sku','ZZM-B','Quantity',25,'NextDate1','31/12/2030')));
  v_s2 := public.fn_spot_stock_fast_sync();
  PERFORM pg_temp.rpt('9.10 Quantity ilegivel pulada (estoque mantido); outro SKU do lote segue',
    (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-A') = 100
    AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-B') = 25
    AND (SELECT next_date_1 IS NULL FROM public.produtos_padronizacao_variantes WHERE sku = 'ZZM-B'), v_s2::text);

  -- 9.11 wrapper de compatibilidade fn_import_stock_from_spot usa o mesmo caminho
  SELECT * INTO v_r FROM public.fn_import_stock_from_spot(jsonb_build_array(jsonb_build_object('Sku','ZZM-A','Quantity',150)));
  PERFORM pg_temp.rpt('9.11 fn_import_stock_from_spot delegando (Bronze -> Prata -> Ouro)',
    v_r.total_processed = 1 AND v_r.total_updated = 1 AND v_r.total_errors = 0
    AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-A') = 150
    AND (SELECT stock_data->>'Quantity' FROM public.supplier_products_raw WHERE supplier_sku = 'ZZM-A') = '150', v_r.details::text);

  -- 9.12 harvest de ponta a ponta com resposta HTTP simulada (net._http_response)
  BEGIN
    INSERT INTO net._http_response(id, status_code, content)
    VALUES (987654321, 200, jsonb_build_object('Stocks', jsonb_build_array(
        jsonb_build_object('Sku','ZZM-A','Quantity',200,'NextQuantity1',10,'NextDate1',(CURRENT_DATE + 20)::text),
        jsonb_build_object('Sku','ZZM-C','Quantity',33)))::text);
    INSERT INTO public.spot_stock_collect_log(phase, status, net_request_id) VALUES ('stocks', 'pending', 987654321);
    PERFORM public.fn_spot_stock_collect_harvest();
    SELECT status, error_message INTO v_r FROM public.spot_stock_collect_log WHERE net_request_id = 987654321;
    PERFORM pg_temp.rpt('9.12 harvest grava Bronze e propaga ao Ouro (log ok)',
      v_r.status = 'ok'
      AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-A') = 200
      AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-C') = 33
      AND (SELECT (e->>'stock_quantity')::int FROM public.products p, jsonb_array_elements(p.color_swatches) e WHERE p.id = v_p2) = 33,
      COALESCE(v_r.error_message, ''));
  EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
    PERFORM pg_temp.skip('9.12 harvest de ponta a ponta', 'sem acesso a net._http_response neste ambiente: ' || SQLERRM);
  END;

  -- 9.12b causa raiz do estoque parado: resposta do pedido emitido no harvest anterior tem ~60 min (started_at = agora - 60min05s)
  -- e tem de ser processada, nao marcada como 'sem resposta do pg_net (timeout)'.
  BEGIN
    INSERT INTO net._http_response(id, status_code, content)
    VALUES (987654322, 200, jsonb_build_object('Stocks', jsonb_build_array(
        jsonb_build_object('Sku','ZZM-B','Quantity',77)))::text);
    INSERT INTO public.spot_stock_collect_log(phase, status, net_request_id, started_at)
    VALUES ('stocks', 'pending', 987654322, now() - interval '60 minutes 5 seconds');
    -- auth pendente com a mesma idade continua sendo marcado como timeout (Fase 1 nao mudou)
    INSERT INTO public.spot_stock_collect_log(phase, status, net_request_id, started_at)
    VALUES ('auth', 'pending', 987654323, now() - interval '60 minutes 5 seconds');
    PERFORM public.fn_spot_stock_collect_harvest();
    SELECT status, error_message INTO v_r FROM public.spot_stock_collect_log WHERE net_request_id = 987654322;
    PERFORM pg_temp.rpt('9.12b resposta de ~60 min (60min05s) e processada, nao marcada timeout',
      v_r.status = 'ok' AND (SELECT stock_quantity FROM public.product_variants WHERE sku = 'ZZM-B') = 77,
      COALESCE(v_r.status, '') || ' ' || COALESCE(v_r.error_message, ''));
    PERFORM pg_temp.rpt('9.12c pendente de stocks com mais de 150 min vira timeout; auth com mais de 60 min tambem',
      (SELECT status FROM public.spot_stock_collect_log WHERE net_request_id = 987654323) = 'error', '');
    INSERT INTO public.spot_stock_collect_log(phase, status, net_request_id, started_at)
    VALUES ('stocks', 'pending', 987654324, now() - interval '151 minutes');
    PERFORM public.fn_spot_stock_collect_harvest();
    PERFORM pg_temp.rpt('9.12d stocks pendente ha 151 min (sem resposta) e marcado timeout',
      (SELECT status || ':' || COALESCE(error_message, '') FROM public.spot_stock_collect_log WHERE net_request_id = 987654324) LIKE 'error:sem resposta do pg_net (timeout)%', '');
  EXCEPTION WHEN insufficient_privilege OR undefined_table THEN
    PERFORM pg_temp.skip('9.12b janela de 150 min do harvest', 'sem acesso a net._http_response neste ambiente: ' || SQLERRM);
  END;

  -- 9.13 (so raws do fixture ZZM-*: o fast_sync sem argumento processa TODO raw STRICKER pendente, inclusive reais de um snapshot)
  -- nada de linha nova no historico do Bronze, nenhuma trava falsa, nenhuma auditoria de edicao humana
  PERFORM pg_temp.rpt('9.13 0 linhas novas em supplier_products_raw_history',
    (SELECT count(*) FROM public.supplier_products_raw_history WHERE raw_id IN (SELECT id FROM public.supplier_products_raw WHERE supplier_sku LIKE 'ZZM-%')) = (SELECT hist FROM _base), '');
  PERFORM pg_temp.rpt('9.14 0 travas falsas em products.locked_fields e nenhuma auditoria nova',
    (SELECT count(*) FROM public.products WHERE id IN (v_p1, v_p2) AND COALESCE(cardinality(locked_fields), 0) > 0) = 0
    AND (SELECT count(*) FROM public.product_edit_audit WHERE product_id IN (v_p1, v_p2)) = (SELECT aud FROM _base), '');

  -- 9.15 ACL: funcoes internas so para postgres/service_role
  SELECT bool_and(NOT has_function_privilege('anon', f, 'EXECUTE') AND NOT has_function_privilege('authenticated', f, 'EXECUTE')
                  AND NOT has_function_privilege('public', f, 'EXECUTE'))
    INTO v_ok
    FROM unnest(ARRAY['public.fn_import_stock_from_spot(jsonb)','public.fn_spot_ingest_stocks_to_bronze(jsonb)',
                      'public.fn_spot_stock_fast_sync()','public.fn_spot_stock_collect_harvest()','public.fn_spot_safe_date(text)']) f;
  PERFORM pg_temp.rpt('9.15 sem EXECUTE para PUBLIC/anon/authenticated', COALESCE(v_ok, false), '');
EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
  PERFORM pg_temp.rpt('9.99 erro inesperado', false, SQLSTATE || ': ' || v_msg);
END
$teste$;

\pset tuples_only on
\pset format unaligned
\pset fieldsep '|'
SELECT status, fornecedor, cenario, left(replace(replace(replace(detalhe, E'\n', ' '), '|', '/'), E'\r', ' '), 400) FROM _res ORDER BY n;
ROLLBACK;
