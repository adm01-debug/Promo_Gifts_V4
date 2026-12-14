-- Assercoes do coletor diario de catalogo SPOT.
-- Cada bloco DO abaixo e um caso: falha = RAISE EXCEPTION (aborta), sucesso = PASS <caso>.

-- ---------- estado base: 10 refs Bronze + 10 produtos ativos ----------
INSERT INTO public.supplier_products_raw (supplier_id, supplier_reference, raw_data, status)
SELECT public.fn_resolve_supplier('STRICKER'),
       'R' || lpad(g::text, 2, '0'),
       jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0'), 'Name', 'Produto ' || g),
       'pending'
FROM generate_series(1, 10) g;

INSERT INTO public.products (supplier_id, supplier_reference, is_active, name)
SELECT public.fn_resolve_supplier('STRICKER'), 'R' || lpad(g::text, 2, '0'), true, 'Produto ' || g
FROM generate_series(1, 10) g;

-- ---------- caso 1: promote fecha o ciclo e respeita falha por ref ----------
DO $c1$
DECLARE
  v jsonb;
  v_proc int;
  v_pend int;
  v_sem_data int;
BEGIN
  INSERT INTO harness.process_result (ref, success) VALUES ('R02', false);

  v := public.fn_spot_catalog_promote_pending(10);

  IF (v->>'promovidos')::int <> 9 THEN
    RAISE EXCEPTION 'caso 1: esperava 9 promovidos, veio %', v->>'promovidos';
  END IF;
  IF (v->>'erros')::int <> 1 THEN
    RAISE EXCEPTION 'caso 1: esperava 1 erro, veio %', v->>'erros';
  END IF;
  IF (v->>'restantes')::int <> 1 THEN
    RAISE EXCEPTION 'caso 1: esperava 1 pendente restante, veio %', v->>'restantes';
  END IF;

  SELECT count(*) FILTER (WHERE status = 'processed'),
         count(*) FILTER (WHERE status = 'pending'),
         count(*) FILTER (WHERE status = 'processed' AND processed_at IS NULL)
    INTO v_proc, v_pend, v_sem_data
  FROM public.supplier_products_raw;

  IF v_proc <> 9 OR v_pend <> 1 OR v_sem_data <> 0 THEN
    RAISE EXCEPTION 'caso 1: estado do Bronze inesperado (processed=%, pending=%, processed_sem_data=%)',
      v_proc, v_pend, v_sem_data;
  END IF;

  RAISE NOTICE 'PASS caso_1_promote_fecha_ciclo';
END;
$c1$;

-- ---------- caso 2: processed_at e o momento da promocao, nao o antigo ----------
DO $c2$
DECLARE
  v_velho int;
BEGIN
  SELECT count(*) INTO v_velho
  FROM public.supplier_products_raw
  WHERE status = 'processed' AND processed_at < now() - interval '1 minute';

  IF v_velho <> 0 THEN
    RAISE EXCEPTION 'caso 2: % linhas ficaram com processed_at antigo', v_velho;
  END IF;

  RAISE NOTICE 'PASS caso_2_processed_at_renovado';
END;
$c2$;

-- ---------- caso 3: p_limit limita quantas refs tentam ser promovidas ----------
DO $c3$
DECLARE
  v jsonb;
BEGIN
  v := public.fn_spot_catalog_promote_pending(1);

  IF (v->>'promovidos')::int <> 0 OR (v->>'erros')::int <> 1 THEN
    RAISE EXCEPTION 'caso 3: p_limit=1 deveria tentar so a ref pendente (veio promovidos=%, erros=%)',
      v->>'promovidos', v->>'erros';
  END IF;

  RAISE NOTICE 'PASS caso_3_limit_respeitado';
END;
$c3$;

-- ---------- caso 4: ref que volta a funcionar sai da fila ----------
DO $c4$
DECLARE
  v jsonb;
BEGIN
  DELETE FROM harness.process_result WHERE ref = 'R02';
  v := public.fn_spot_catalog_promote_pending(1);

  IF (v->>'promovidos')::int <> 1 OR (v->>'restantes')::int <> 0 THEN
    RAISE EXCEPTION 'caso 4: esperava 1 promovido e 0 restantes (veio %, %)',
      v->>'promovidos', v->>'restantes';
  END IF;

  RAISE NOTICE 'PASS caso_4_fila_esvazia';
END;
$c4$;

-- ---------- caso 5: ref ausente do feed desativa o produto ----------
DO $c5$
DECLARE
  v jsonb;
  v_feed jsonb;
  v_ativos int;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0')))
    INTO v_feed FROM generate_series(1, 9) g;

  v := public.fn_spot_catalog_deactivate_absent(gen_random_uuid(), v_feed);

  IF (v->>'desativados')::int <> 1 THEN
    RAISE EXCEPTION 'caso 5: esperava 1 desativado, veio %', v->>'desativados';
  END IF;
  IF (v->>'reativados')::int <> 0 THEN
    RAISE EXCEPTION 'caso 5: nao deveria reativar nada, veio %', v->>'reativados';
  END IF;

  SELECT count(*) INTO v_ativos FROM public.products WHERE is_active;
  IF v_ativos <> 9 THEN
    RAISE EXCEPTION 'caso 5: esperava 9 produtos ativos, veio %', v_ativos;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.spot_catalog_absent_log l
     WHERE l.supplier_reference = 'R10' AND l.action = 'deactivated'
  ) THEN
    RAISE EXCEPTION 'caso 5: falta o registro de desativacao de R10';
  END IF;

  RAISE NOTICE 'PASS caso_5_desativa_ausente';
END;
$c5$;

-- ---------- caso 6: rodar de novo nao duplica desativacao nem historico ----------
DO $c6$
DECLARE
  v jsonb;
  v_feed jsonb;
  v_logs int;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0')))
    INTO v_feed FROM generate_series(1, 9) g;

  v := public.fn_spot_catalog_deactivate_absent(gen_random_uuid(), v_feed);

  IF (v->>'desativados')::int <> 0 THEN
    RAISE EXCEPTION 'caso 6: nao deveria desativar de novo, veio %', v->>'desativados';
  END IF;

  SELECT count(*) INTO v_logs
  FROM public.spot_catalog_absent_log l
  WHERE l.supplier_reference = 'R10' AND l.action = 'deactivated';

  IF v_logs <> 1 THEN
    RAISE EXCEPTION 'caso 6: historico duplicado (% registros de desativacao de R10)', v_logs;
  END IF;

  RAISE NOTICE 'PASS caso_6_idempotente';
END;
$c6$;

-- ---------- caso 7: produto desativado pelo coletor volta quando reaparece ----------
DO $c7$
DECLARE
  v jsonb;
  v_feed jsonb;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0')))
    INTO v_feed FROM generate_series(1, 10) g;

  v := public.fn_spot_catalog_deactivate_absent(gen_random_uuid(), v_feed);

  IF (v->>'reativados')::int <> 1 THEN
    RAISE EXCEPTION 'caso 7: esperava 1 reativado, veio %', v->>'reativados';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.products WHERE supplier_reference = 'R10' AND is_active) THEN
    RAISE EXCEPTION 'caso 7: R10 continua inativo';
  END IF;

  RAISE NOTICE 'PASS caso_7_reativa_retorno';
END;
$c7$;

-- ---------- caso 8: feed truncado nunca derruba o catalogo (trava de sanidade) ----------
DO $c8$
DECLARE
  v jsonb;
  v_feed jsonb;
  v_ativos int;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0')))
    INTO v_feed FROM generate_series(1, 5) g;

  v := public.fn_spot_catalog_deactivate_absent(gen_random_uuid(), v_feed);

  IF v->>'skipped' IS DISTINCT FROM 'feed_truncado' THEN
    RAISE EXCEPTION 'caso 8: esperava skipped=feed_truncado, veio %', v;
  END IF;

  SELECT count(*) INTO v_ativos FROM public.products WHERE is_active;
  IF v_ativos <> 10 THEN
    RAISE EXCEPTION 'caso 8: trava falhou, % produtos ativos (esperava 10)', v_ativos;
  END IF;

  RAISE NOTICE 'PASS caso_8_trava_feed_truncado';
END;
$c8$;

-- ---------- caso 9: autenticacao recusada aborta o ciclo sem tocar o catalogo ----------
DO $c9$
DECLARE
  v jsonb;
  v_ingest int;
BEGIN
  INSERT INTO harness.http_script (seq, status, content) VALUES (1, 500, 'upstream indisponivel');

  SELECT count(*) INTO v_ingest FROM harness.ingest_calls;

  v := public.fn_spot_catalog_collect_sync(false, 400);

  IF v->>'error' IS DISTINCT FROM 'auth' THEN
    RAISE EXCEPTION 'caso 9: esperava error=auth, veio %', v;
  END IF;

  IF (SELECT count(*) FROM harness.ingest_calls) <> v_ingest THEN
    RAISE EXCEPTION 'caso 9: ingestao rodou mesmo com auth recusada';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.spot_catalog_collect_log l
     WHERE l.phase = 'auth' AND l.status = 'error' AND l.http_status = 500
  ) THEN
    RAISE EXCEPTION 'caso 9: falta o registro de erro da fase auth';
  END IF;

  RAISE NOTICE 'PASS caso_9_auth_recusada';
END;
$c9$;

-- ---------- caso 10: ciclo completo grava todas as fases ----------
DO $c10$
DECLARE
  v jsonb;
  v_payload jsonb;
  v_fases int;
BEGIN
  INSERT INTO harness.http_script (seq, status, content)
  VALUES (10, 200, '{"Token":"0123456789abcdef0123456789abcdef"}');

  SELECT jsonb_build_object(
           'Language', 'PT',
           'Count', 10,
           'ErrorCode', 0,
           'OptionalsComplete', jsonb_agg(
             jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0'), 'Name', 'Produto ' || g))
         )
    INTO v_payload FROM generate_series(1, 10) g;

  INSERT INTO harness.http_script (seq, status, content) VALUES (11, 200, v_payload::text);

  v := public.fn_spot_catalog_collect_sync(false, 400);

  IF v ? 'error' THEN
    RAISE EXCEPTION 'caso 10: ciclo falhou: %', v;
  END IF;
  IF (v->>'feed_count')::int <> 10 THEN
    RAISE EXCEPTION 'caso 10: esperava feed_count=10, veio %', v->>'feed_count';
  END IF;
  IF (v->'ingest'->>'upserted')::int <> 10 THEN
    RAISE EXCEPTION 'caso 10: ingestao nao passou os 10 itens: %', v->'ingest';
  END IF;

  SELECT count(*) INTO v_fases
  FROM public.spot_catalog_collect_log l
  WHERE l.phase IN ('auth','fetch','ingest','promote','deactivate') AND l.status IN ('ok','skipped');

  IF v_fases < 5 THEN
    RAISE EXCEPTION 'caso 10: so % fases registradas com sucesso (esperava 5)', v_fases;
  END IF;

  IF (SELECT count(*) FROM harness.ingest_calls c WHERE c.items = 10) <> 1 THEN
    RAISE EXCEPTION 'caso 10: ingest_bronze_batch nao foi chamado com 10 itens';
  END IF;

  RAISE NOTICE 'PASS caso_10_ciclo_completo';
END;
$c10$;

-- ---------- caso 11: guard de frescor evita novo download do feed de 30 MB ----------
DO $c11$
DECLARE
  v jsonb;
  v_antes int;
  v_depois int;
BEGIN
  SELECT count(*) INTO v_antes FROM harness.http_calls;

  v := public.fn_spot_catalog_collect_sync(false, 400);

  SELECT count(*) INTO v_depois FROM harness.http_calls;

  IF v->>'skipped' IS DISTINCT FROM 'catalogo_fresco' THEN
    RAISE EXCEPTION 'caso 11: esperava skipped=catalogo_fresco, veio %', v;
  END IF;
  IF v_depois <> v_antes THEN
    RAISE EXCEPTION 'caso 11: guard de frescor nao impediu a chamada HTTP (% -> %)', v_antes, v_depois;
  END IF;

  RAISE NOTICE 'PASS caso_11_guard_frescor';
END;
$c11$;

-- ---------- caso 12: p_force ignora o guard (uso manual/recuperacao) ----------
DO $c12$
DECLARE
  v jsonb;
  v_antes int;
  v_depois int;
  v_payload jsonb;
BEGIN
  SELECT count(*) INTO v_antes FROM harness.http_calls;

  INSERT INTO harness.http_script (seq, status, content)
  VALUES (20, 200, '{"Token":"0123456789abcdef0123456789abcdef"}');

  SELECT jsonb_build_object(
           'Language', 'PT', 'Count', 10, 'ErrorCode', 0,
           'OptionalsComplete', jsonb_agg(
             jsonb_build_object('ProdReference', 'R' || lpad(g::text, 2, '0'), 'Name', 'Produto ' || g))
         )
    INTO v_payload FROM generate_series(1, 10) g;

  INSERT INTO harness.http_script (seq, status, content) VALUES (21, 200, v_payload::text);

  v := public.fn_spot_catalog_collect_sync(true, 400);

  SELECT count(*) INTO v_depois FROM harness.http_calls;

  IF v ? 'skipped' THEN
    RAISE EXCEPTION 'caso 12: force deveria ignorar o guard, veio %', v;
  END IF;
  IF v_depois - v_antes <> 2 THEN
    RAISE EXCEPTION 'caso 12: force deveria fazer 2 chamadas (auth+feed), fez %', v_depois - v_antes;
  END IF;

  RAISE NOTICE 'PASS caso_12_force';
END;
$c12$;

-- ---------- caso 13: superficie de permissao ----------
DO $c13$
DECLARE
  v_anon_exec boolean;
  v_auth_exec boolean;
  v_svc_exec  boolean;
  v_auth_read boolean;
  v_anon_read boolean;
BEGIN
  SELECT has_function_privilege('anon', 'public.fn_spot_catalog_collect_sync(boolean,integer)', 'EXECUTE'),
         has_function_privilege('authenticated', 'public.fn_spot_catalog_collect_sync(boolean,integer)', 'EXECUTE'),
         has_function_privilege('service_role', 'public.fn_spot_catalog_collect_sync(boolean,integer)', 'EXECUTE')
    INTO v_anon_exec, v_auth_exec, v_svc_exec;

  IF v_anon_exec OR v_auth_exec THEN
    RAISE EXCEPTION 'caso 13: coletor executavel por anon/authenticated';
  END IF;
  IF NOT v_svc_exec THEN
    RAISE EXCEPTION 'caso 13: service_role perdeu o EXECUTE do coletor';
  END IF;

  IF has_function_privilege('authenticated', 'public.fn_spot_catalog_deactivate_absent(uuid,jsonb,numeric)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_spot_catalog_promote_pending(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'caso 13: authenticated executavel em funcao de escrita do coletor';
  END IF;

  SELECT has_table_privilege('authenticated', 'public.spot_catalog_collect_log', 'SELECT'),
         has_table_privilege('anon', 'public.spot_catalog_collect_log', 'SELECT')
    INTO v_auth_read, v_anon_read;

  IF NOT v_auth_read OR v_anon_read THEN
    RAISE EXCEPTION 'caso 13: leitura do log errada (authenticated=%, anon=%)', v_auth_read, v_anon_read;
  END IF;

  RAISE NOTICE 'PASS caso_13_permissoes';
END;
$c13$;

-- ---------- caso 14: cron agendado no horario certo ----------
DO $c14$
DECLARE
  v_cmd text;
  v_sched text;
BEGIN
  SELECT schedule, command INTO v_sched, v_cmd FROM cron.job WHERE jobname = 'spot-catalog-daily-sync';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'caso 14: cron spot-catalog-daily-sync nao foi agendado';
  END IF;
  IF (SELECT schedule FROM cron.job WHERE jobname = 'spot-catalog-daily-sync') <> '15 * * * *' THEN
    RAISE EXCEPTION 'caso 14: agendamento inesperado';
  END IF;
  IF (SELECT command FROM cron.job WHERE jobname = 'spot-catalog-daily-sync') NOT LIKE '%fn_cron_safe_run%' THEN
    RAISE EXCEPTION 'caso 14: cron nao passa por fn_cron_safe_run (sem advisory lock)';
  END IF;

  RAISE NOTICE 'PASS caso_14_cron';
END;
$c14$;
