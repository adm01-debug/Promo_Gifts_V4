\set ON_ERROR_STOP on

DO $$
DECLARE v jsonb; v_rows int; v_status public.supplier_raw_status; v_hash text;
BEGIN
  -- 1) payload com 3 itens (1 sem TableCodeOption) -> 2 gravados, 1 pulado
  v := public.fn_spot_customization_ingest(jsonb_build_object('CustomizationTables', jsonb_build_array(
        jsonb_build_object('TableCodeOption','DUV1-01-F','TableCode','DUV1-01','CustomizationTypeName','UV Digital','MinQt1','1','Price1','74.000'),
        jsonb_build_object('TableCodeOption','SCR1-01-01','TableFullcode','SCR1-01-01','CustomizationTypeName','Silk Screen','MinQt1','10','Price1','3.500'),
        jsonb_build_object('TableCode','X','Price1','1'))));
  IF (v->>'fetched')::int <> 3 THEN RAISE EXCEPTION 'fetched=%', v->>'fetched'; END IF;
  IF (v->>'upserted')::int <> 2 THEN RAISE EXCEPTION 'upserted=%', v->>'upserted'; END IF;
  IF (v->>'skipped')::int <> 1 THEN RAISE EXCEPTION 'skipped=%', v->>'skipped'; END IF;

  SELECT count(*) INTO v_rows FROM public.supplier_customization_raw;
  IF v_rows <> 2 THEN RAISE EXCEPTION 'linhas bronze=%', v_rows; END IF;

  -- 2) table_code derivado quando ausente (DUV1-01-F -> DUV1-01)
  SELECT table_code INTO v_hash FROM public.supplier_customization_raw WHERE table_code_option='DUV1-01-F';
  IF v_hash <> 'DUV1-01' THEN RAISE EXCEPTION 'table_code derivado=%', v_hash; END IF;

  -- 3) regravação idêntica é idempotente (mesma linha, status segue)
  PERFORM public.fn_spot_customization_ingest(jsonb_build_object('CustomizationTables', jsonb_build_array(
        jsonb_build_object('TableCodeOption','DUV1-01-F','TableCode','DUV1-01','CustomizationTypeName','UV Digital','MinQt1','1','Price1','74.000'))));
  SELECT count(*) INTO v_rows FROM public.supplier_customization_raw;
  IF v_rows <> 2 THEN RAISE EXCEPTION 'idempotencia quebrou: linhas=%', v_rows; END IF;
  SELECT status INTO v_status FROM public.supplier_customization_raw WHERE table_code_option='DUV1-01-F';
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'status apos reingestao=%', v_status; END IF;

  -- 4) payload inválido falha alto (não grava nada silenciosamente)
  BEGIN
    PERFORM public.fn_spot_customization_ingest('{}'::jsonb);
    RAISE EXCEPTION 'payload invalido deveria ter falhado';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%sem array CustomizationTables%' THEN RAISE; END IF;
  END;

  RAISE NOTICE 'spot-customization-ingest: 4 assercoes OK';
END $$;

SELECT 'spot-customization-ingest OK' AS resultado;

DO $$
DECLARE v jsonb; v_phase text; v_status text;
BEGIN
  RAISE NOTICE 'teste 5';
  -- 5) Bronze fresco e sem pendencia: o tick nao gasta cota
  UPDATE public.supplier_customization_raw SET updated_at = now();
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'fresco' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;

  RAISE NOTICE 'teste 6';
  -- 6) Bronze velho e sem chave no Vault: falha alto e registra no log
  UPDATE public.supplier_customization_raw SET updated_at = now() - interval '30 days';
  DELETE FROM public.test_spot_key;
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'sem_chave' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;
  SELECT phase, status INTO v_phase, v_status FROM public.spot_stock_collect_log
   WHERE phase = 'cust_auth' ORDER BY id DESC LIMIT 1;
  IF v_phase <> 'cust_auth' OR v_status <> 'error' THEN
    RAISE EXCEPTION 'log auth = %/%', v_phase, v_status;
  END IF;

  RAISE NOTICE 'teste 7';
  -- 7) Bronze velho com chave: dispara autenticacao e registra pendencia
  INSERT INTO public.test_spot_key VALUES ('chave-de-teste');
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'disparou_auth' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;
  SELECT phase, status INTO v_phase, v_status FROM public.spot_stock_collect_log
   WHERE phase = 'cust_auth' ORDER BY id DESC LIMIT 1;
  IF v_phase <> 'cust_auth' OR v_status <> 'pending' THEN
    RAISE EXCEPTION 'log auth = %/%', v_phase, v_status;
  END IF;

  RAISE NOTICE 'teste 8';
  -- 8) Auth pendente sem resposta ainda: o tick nao duplica disparo
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'auth_pendente' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;

  RAISE NOTICE 'teste 9';
  -- 9) Resposta 401 no auth: marca erro, nao segue para o fetch
  INSERT INTO net._http_response (id, status_code, content) VALUES (1, 401, '{"erro":"nao autorizado"}')
  ON CONFLICT (id) DO UPDATE SET status_code = 401, content = EXCLUDED.content;
  UPDATE public.spot_stock_collect_log SET net_request_id = 1 WHERE phase = 'cust_auth' AND status = 'pending';
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'auth_erro' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;
  SELECT status INTO v_status FROM public.spot_stock_collect_log WHERE phase='cust_auth' ORDER BY id DESC LIMIT 1;
  IF v_status <> 'error' THEN RAISE EXCEPTION 'auth status=%', v_status; END IF;

  RAISE NOTICE 'teste 10';
  -- 10) Token ok: dispara o fetch das tabelas
  INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id, http_status, finished_at)
  VALUES ('cust_auth','ok',1,200,now());
  INSERT INTO net._http_response (id, status_code, content) VALUES (1, 200, '{"Token":"abc123"}')
  ON CONFLICT (id) DO UPDATE SET status_code = 200, content = EXCLUDED.content;
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'disparou_fetch' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;

  RAISE NOTICE 'teste 11';
  -- 11) Fetch pendente sem resposta: aguarda
  DELETE FROM net._http_response;
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'fetch_pendente' THEN RAISE EXCEPTION 'step=%', v->>'step'; END IF;

  RAISE NOTICE 'teste 12';
  -- 12) Resposta do fetch: ingere no Bronze e fecha o log
  INSERT INTO net._http_response (id, status_code, content) VALUES (1, 200,
    '{"CustomizationTables":[{"TableCodeOption":"UV9-01-F","TableCode":"UV9-01","CustomizationTypeName":"UV Digital","Price1":"80.000"}]}')
  ON CONFLICT (id) DO UPDATE SET status_code = 200, content = EXCLUDED.content;
  UPDATE public.spot_stock_collect_log SET net_request_id = 1 WHERE phase = 'cust_fetch' AND status = 'pending';
  v := public.fn_spot_customization_sync_tick();
  IF v->>'step' <> 'ingerido' THEN RAISE EXCEPTION 'step=% detalhe=%', v->>'step', v::text; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.supplier_customization_raw WHERE table_code_option = 'UV9-01-F') THEN
    RAISE EXCEPTION 'fetch nao chegou ao Bronze';
  END IF;
  SELECT status INTO v_status FROM public.spot_stock_collect_log WHERE phase='cust_fetch' ORDER BY id DESC LIMIT 1;
  IF v_status <> 'ok' THEN RAISE EXCEPTION 'fetch status=%', v_status; END IF;

  RAISE NOTICE 'spot-customization-tick: 8 assercoes OK';
END $$;

DO $$
DECLARE v_id uuid; v_hash text; v_status public.supplier_raw_status; v_proc timestamptz; v_col text;
BEGIN
  -- 13) hash persistido no Bronze (a coluna e NOT NULL sem default em producao)
  SELECT content_hash, status INTO v_hash, v_status
    FROM public.supplier_customization_raw WHERE table_code_option = 'DUV1-01-F';
  IF v_hash IS NULL THEN RAISE EXCEPTION 'content_hash nulo apos ingest'; END IF;
  v_col := encode(digest((SELECT raw_data::text FROM public.supplier_customization_raw
                          WHERE table_code_option = 'DUV1-01-F'),'sha256'),'hex');
  IF v_hash <> v_col THEN RAISE EXCEPTION 'hash divergente do raw_data'; END IF;

  -- 14) item ja processado e reingerido igual NAO volta para a fila
  UPDATE public.supplier_customization_raw
     SET status = 'success', processed_at = now() - interval '1 day', process_errors = '[]'::jsonb
   WHERE table_code_option = 'DUV1-01-F';
  PERFORM public.fn_spot_customization_ingest(jsonb_build_object('CustomizationTables', jsonb_build_array(
        jsonb_build_object('TableCodeOption','DUV1-01-F','TableCode','DUV1-01','CustomizationTypeName','UV Digital','MinQt1','1','Price1','74.000'))));
  SELECT status, processed_at INTO v_status, v_proc
    FROM public.supplier_customization_raw WHERE table_code_option = 'DUV1-01-F';
  IF v_status <> 'success' THEN RAISE EXCEPTION 'reingestao identica reabriu o item: status=%', v_status; END IF;
  IF v_proc IS NULL THEN RAISE EXCEPTION 'processed_at perdido em reingestao identica'; END IF;

  -- 15) conteudo novo volta para pending e limpa o rastro do processamento
  PERFORM public.fn_spot_customization_ingest(jsonb_build_object('CustomizationTables', jsonb_build_array(
        jsonb_build_object('TableCodeOption','DUV1-01-F','TableCode','DUV1-01','CustomizationTypeName','UV Digital','MinQt1','1','Price1','79.500'))));
  SELECT status, processed_at, content_hash INTO v_status, v_proc, v_hash
    FROM public.supplier_customization_raw WHERE table_code_option = 'DUV1-01-F';
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'conteudo novo nao reabriu: status=%', v_status; END IF;
  IF v_proc IS NOT NULL THEN RAISE EXCEPTION 'processed_at nao foi limpo'; END IF;
  v_col := encode(digest((SELECT raw_data::text FROM public.supplier_customization_raw
                          WHERE table_code_option = 'DUV1-01-F'),'sha256'),'hex');
  IF v_hash <> v_col THEN RAISE EXCEPTION 'hash nao acompanhou o conteudo novo'; END IF;

  -- 16) preco alterado chega ao raw_data (o pipeline de Gold le dai)
  IF (SELECT raw_data->>'Price1' FROM public.supplier_customization_raw
       WHERE table_code_option = 'DUV1-01-F') <> '79.500' THEN
    RAISE EXCEPTION 'raw_data nao reflete o preco novo';
  END IF;

  RAISE NOTICE 'spot-customization-bronze: 4 assercoes OK';
END $$;
