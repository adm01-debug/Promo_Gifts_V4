-- Testes da E161 (monitor de rotinas agendadas + correcoes). Roda contra o cron.fake (fake_cron.sql).
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_msg; END IF;
  RAISE NOTICE 'ok: %', p_msg;
END $$;

CREATE FUNCTION pg_temp.limpa() RETURNS void LANGUAGE sql AS $$
  TRUNCATE public.workspace_notifications, public.cron_monitor_estado, cron.job_run_details, cron.job RESTART IDENTITY;
$$;

CREATE FUNCTION pg_temp.quando(p_ts timestamptz) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT to_char(p_ts AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "as" HH24:MI') $$;

CREATE FUNCTION pg_temp.msg_limpa(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT 'motivo resumido: ' || left(regexp_replace(regexp_replace(p, '[[:digit:]]{6,}', '***', 'g'), '\s+', ' ', 'g'), 160) $$;

-- 1) NORMAL -------------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint; v_antes int;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('rotina-boa', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'succeeded', now() - interval '10 minutes', now() - interval '9 minutes', 'ok');
  SELECT count(*) INTO v_antes FROM cron.job_run_details;
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'ok')::boolean, 'normal: retorna ok=true');
  PERFORM pg_temp.ok((v->>'quebras')::int = 0, 'normal: quebras=0');
  PERFORM pg_temp.ok((v->>'avisos')::int = 0, 'normal: avisos=0');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 0, 'normal: nao cria estado');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 0, 'normal: nao cria notificacao');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job_run_details) = v_antes, 'normal: nao altera historico');
END $$;

-- execucao 'connecting' (transitoria) nao conta como falha nem como ausencia
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('rotina-em-curso', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time)
  VALUES (jid, 'succeeded', now() - interval '20 minutes', now() - interval '10 minutes'),
         (jid, 'connecting', now() - interval '1 minute', NULL);
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 0, 'em curso: connecting nao gera aviso');
END $$;

-- 2) ERRO ---------------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE
  v jsonb; jid bigint; rid bigint; v_start timestamptz;
  v_msg text := E'ERROR: deadlock detected while updating table\n  DETAIL: Process 123456 waits for lock;   retry 987654321 at 2027-01-02 10:00:00';
  v_quando text; v_motivo text; e public.cron_monitor_estado%rowtype;
  n_d1 public.workspace_notifications%rowtype;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('rotina-que-falha', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;  -- nao interfere nas contagens do teste
  v_start := now() - interval '5 minutes';
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', v_start, v_start + interval '5 seconds', v_msg) RETURNING runid INTO rid;

  v := public.fn_monitor_rotinas_agendadas();
  v_quando := pg_temp.quando(v_start);
  v_motivo := pg_temp.msg_limpa(v_msg);

  PERFORM pg_temp.ok((v->>'quebras')::int = 1, 'erro: 1 quebra');
  PERFORM pg_temp.ok((v->>'avisos')::int = 2, 'erro: 2 avisos (dev + admin ativos)');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 2, 'erro: 2 notificacoes');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications WHERE user_id = '00000000-0000-0000-0000-0000000000d3') = 0, 'erro: admin inativo nao recebe');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications WHERE user_id = '00000000-0000-0000-0000-0000000000d4') = 0, 'erro: vendedor nao recebe');
  PERFORM pg_temp.ok((SELECT array_agg(user_id::text ORDER BY user_id) FROM public.workspace_notifications)
    = ARRAY['00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2'], 'erro: destinatarios sao d1 (dev) e d2 (admin)');

  SELECT * INTO n_d1 FROM public.workspace_notifications WHERE user_id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.ok(n_d1.type = 'error', 'erro: type=error');
  PERFORM pg_temp.ok(n_d1.category = 'system', 'erro: category=system');
  PERFORM pg_temp.ok(n_d1.action_url = '/admin/alertas', 'erro: action_url=/admin/alertas');
  PERFORM pg_temp.ok(n_d1.is_read IS NOT TRUE, 'erro: nasce como nao lida');
  PERFORM pg_temp.ok(n_d1.title = 'Rotina "rotina-que-falha" parou por erro em ' || v_quando, 'erro: titulo com nome e horario de Brasilia -> ' || n_d1.title);
  PERFORM pg_temp.ok(n_d1.message = 'A rotina agendada "rotina-que-falha" falhou em ' || v_quando || ' (horario de Brasilia). ' || v_motivo || '.', 'erro: mensagem -> ' || n_d1.message);
  PERFORM pg_temp.ok(v_motivo LIKE 'motivo resumido: %', 'erro: motivo resumido');
  PERFORM pg_temp.ok(position('123456' in n_d1.message) = 0, 'erro: sequencia longa de digitos sanitizada');
  PERFORM pg_temp.ok(position('***' in n_d1.message) > 0, 'erro: digitos longos viram ***');
  PERFORM pg_temp.ok(n_d1.metadata->>'kind' = 'rotina_falhou', 'erro: metadata.kind=rotina_falhou');
  PERFORM pg_temp.ok(n_d1.metadata->>'source' = 'cron-monitor', 'erro: metadata.source=cron-monitor');
  PERFORM pg_temp.ok(n_d1.metadata->>'jobname' = 'rotina-que-falha', 'erro: metadata.jobname');
  PERFORM pg_temp.ok((n_d1.metadata->>'jobid')::bigint = jid, 'erro: metadata.jobid');
  PERFORM pg_temp.ok((n_d1.metadata->>'falha_em')::timestamptz = v_start, 'erro: metadata.falha_em');
  PERFORM pg_temp.ok(n_d1.metadata->>'motivo_resumido' = v_motivo, 'erro: metadata.motivo_resumido');
  PERFORM pg_temp.ok(n_d1.idempotency_key = 'cron-monitor:' || jid || ':' || jid || ':falhou:' || rid, 'erro: idempotency_key unica -> ' || n_d1.idempotency_key);

  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.chave = jid || ':falhou:' || rid, 'erro: estado.chave com runid');
  PERFORM pg_temp.ok(e.tipo = 'falhou', 'erro: estado.tipo=falhou');
  PERFORM pg_temp.ok(e.estado = 'aviso', 'erro: estado=aviso');
  PERFORM pg_temp.ok(e.ultima_execucao = v_start AND e.runid = rid, 'erro: estado guarda ultima execucao/runid');
  PERFORM pg_temp.ok(e.motivo = v_motivo, 'erro: estado.motivo = motivo resumido');
  PERFORM pg_temp.ok(e.entrega_estado = 'pendente', 'erro: entrega nasce pendente (lease de 15 min)');
  PERFORM pg_temp.ok(e.entrega_tentativas = 1, 'erro: 1 avaliacao de entrega');
  PERFORM pg_temp.ok((v->>'entrega_pendente')::int = 1, 'erro: contador entrega_pendente=1');
END $$;

-- 3) VAZIO --------------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('novo-sem-historico', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 0 AND (v->>'quebras')::int = 0, 'vazio: job sem historico nao avisa');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 0, 'vazio: nenhuma notificacao');
END $$;

SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb;
BEGIN
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'ok')::boolean AND (v->>'avisos')::int = 0 AND (v->>'quebras')::int = 0, 'vazio: banco sem jobs retorna ok sem aviso');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 0, 'vazio: banco sem jobs nao cria notificacao');
END $$;

SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('desligado', '30 * * * *', 'select 1', false) RETURNING jobid INTO jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time) VALUES (jid, 'succeeded', now() - interval '10 days', now() - interval '10 days');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 0, 'vazio: job inativo nao avisa ausencia');
END $$;

SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('semanal', '30 3 * * 1', 'select 1', true) RETURNING jobid INTO jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time) VALUES (jid, 'succeeded', now() - interval '10 days', now() - interval '10 days');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 0, 'vazio: schedule semanal (tolerancia NULL) nao avisa');
END $$;
-- 4) LIMITE -------------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint; tol bigint;
BEGIN
  tol := public.fn_cron_tol_secs('30 * * * *');
  PERFORM pg_temp.ok(tol = 93600, 'limite: tolerancia diaria = 26h (93600), veio ' || tol);
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('no-limite', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  -- idade um pouco menor que a tolerancia (margem para o relogio avancar entre as instrucoes): ainda no prazo
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time)
  VALUES (jid, 'succeeded', now() - make_interval(secs => tol) + interval '3 seconds', now() - make_interval(secs => tol) + interval '1 minute');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 0, 'limite: dentro da tolerancia nao avisa');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 0, 'limite: dentro da tolerancia nao cria estado');
END $$;

SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint; tol bigint; v_start timestamptz; v_quando text; v_quando_curto text;
  n public.workspace_notifications%rowtype; e public.cron_monitor_estado%rowtype;
BEGIN
  tol := public.fn_cron_tol_secs('30 * * * *');
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('passou-do-limite', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  v_start := now() - make_interval(secs => tol) - interval '7 seconds';
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time) VALUES (jid, 'succeeded', v_start, v_start + interval '1 minute');

  v := public.fn_monitor_rotinas_agendadas();
  v_quando := pg_temp.quando(v_start);
  v_quando_curto := to_char(v_start AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "as" HH24:MI');

  PERFORM pg_temp.ok((v->>'quebras')::int = 1, 'limite: um pouco alem da tolerancia ja e quebra');
  PERFORM pg_temp.ok((v->>'avisos')::int = 2, 'limite: 2 avisos');
  SELECT * INTO n FROM public.workspace_notifications WHERE user_id = '00000000-0000-0000-0000-0000000000d1';
  PERFORM pg_temp.ok(n.type = 'warning', 'limite: ausencia e warning');
  PERFORM pg_temp.ok(n.category = 'system' AND n.action_url = '/admin/alertas', 'limite: category/action_url');
  PERFORM pg_temp.ok(n.title = 'Rotina "passou-do-limite" deixou de rodar (sem execucao desde ' || v_quando || ')', 'limite: titulo -> ' || n.title);
  PERFORM pg_temp.ok(n.message LIKE 'A rotina agendada "passou-do-limite" (30 * * * *) nao tem execucao desde ' || v_quando || ' (horario de Brasilia), alem do tempo tolerado de ' || tol || ' segundos.%', 'limite: mensagem -> ' || n.message);
  PERFORM pg_temp.ok(n.metadata->>'kind' = 'rotina_ausente' AND n.metadata->>'source' = 'cron-monitor', 'limite: metadata kind/source');
  PERFORM pg_temp.ok(n.metadata->>'motivo_resumido' = 'a rotina nao roda desde ' || v_quando_curto, 'limite: motivo_resumido -> ' || (n.metadata->>'motivo_resumido'));
  PERFORM pg_temp.ok(n.idempotency_key = 'cron-monitor:' || jid || ':' || jid || ':ausente:' || to_char(v_start AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISS'), 'limite: idempotency_key de ausencia -> ' || n.idempotency_key);
  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.tipo = 'ausente' AND e.estado = 'aviso', 'limite: estado tipo=ausente');
  PERFORM pg_temp.ok(e.chave = jid || ':ausente:' || to_char(v_start AT TIME ZONE 'UTC', 'YYYYMMDDHH24MISS'), 'limite: chave de ausencia usa o ultimo inicio em UTC -> ' || e.chave);
  PERFORM pg_temp.ok(e.motivo LIKE 'a rotina nao roda desde %', 'limite: estado.motivo de ausencia');
  PERFORM pg_temp.ok(e.runid IS NOT NULL AND e.ultima_execucao = v_start, 'limite: estado guarda ultima execucao');
END $$;

-- 5) SEM PERMISSAO ------------------------------------------------------------------------------------
DO $$
BEGIN
  PERFORM pg_temp.ok(has_function_privilege('service_role', 'public.fn_monitor_rotinas_agendadas()', 'execute'), 'permissao: service_role executa o monitor');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.fn_monitor_rotinas_agendadas()', 'execute'), 'permissao: anon sem EXECUTE');
  PERFORM pg_temp.ok(NOT has_function_privilege('authenticated', 'public.fn_monitor_rotinas_agendadas()', 'execute'), 'permissao: authenticated sem EXECUTE');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.fn_cron_tol_secs(text)', 'execute'), 'permissao: anon sem EXECUTE em fn_cron_tol_secs');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.fn_cron_intervalo(text)', 'execute'), 'permissao: anon sem EXECUTE em fn_cron_intervalo');
  PERFORM pg_temp.ok(NOT has_function_privilege('authenticated', 'public.fn_cron_tol_secs(text)', 'execute'), 'permissao: authenticated sem EXECUTE em fn_cron_tol_secs');
  PERFORM pg_temp.ok(NOT has_function_privilege('authenticated', 'public.fn_cron_intervalo(text)', 'execute'), 'permissao: authenticated sem EXECUTE em fn_cron_intervalo');
  PERFORM pg_temp.ok(NOT has_table_privilege('anon', 'public.cron_monitor_estado', 'select'), 'permissao: anon sem SELECT na tabela');
  PERFORM pg_temp.ok(NOT has_table_privilege('anon', 'public.cron_monitor_estado', 'insert, update, delete'), 'permissao: anon sem escrita na tabela');
  PERFORM pg_temp.ok(has_table_privilege('authenticated', 'public.cron_monitor_estado', 'select'), 'permissao: authenticated com SELECT (filtrado por RLS)');
  PERFORM pg_temp.ok(NOT has_table_privilege('authenticated', 'public.cron_monitor_estado', 'insert, update, delete'), 'permissao: authenticated sem escrita na tabela');
  PERFORM pg_temp.ok(has_table_privilege('service_role', 'public.cron_monitor_estado', 'select, insert, update, delete'), 'permissao: service_role le e grava');
  PERFORM pg_temp.ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.cron_monitor_estado'::regclass), 'permissao: RLS habilitada');
  PERFORM pg_temp.ok((SELECT count(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cron_monitor_estado') = 1, 'permissao: exatamente 1 policy na tabela');
  PERFORM pg_temp.ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.fn_monitor_rotinas_agendadas()'::regprocedure), 'permissao: monitor e SECURITY DEFINER');
  PERFORM pg_temp.ok(array_to_string((SELECT proconfig FROM pg_proc WHERE oid = 'public.fn_monitor_rotinas_agendadas()'::regprocedure), ',') LIKE 'search_path=%', 'permissao: monitor fixa search_path');
END $$;

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.fn_monitor_rotinas_agendadas();
    RAISE EXCEPTION 'FALHOU: anon conseguiu executar o monitor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM count(*) FROM public.cron_monitor_estado;
    RAISE EXCEPTION 'FALHOU: anon conseguiu ler cron_monitor_estado';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'ok: anon sem EXECUTE no monitor e sem SELECT na tabela';
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.fn_monitor_rotinas_agendadas();
    RAISE EXCEPTION 'FALHOU: authenticated conseguiu executar o monitor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RAISE NOTICE 'ok: authenticated sem EXECUTE no monitor';
END $$;
RESET ROLE;

-- guarda interna: mesmo com EXECUTE concedido, sessao de usuario comum e recusada
GRANT EXECUTE ON FUNCTION public.fn_monitor_rotinas_agendadas() TO authenticated;
SET SESSION AUTHORIZATION authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.fn_monitor_rotinas_agendadas();
    RAISE EXCEPTION 'FALHOU: guarda interna nao recusou usuario comum';
  EXCEPTION WHEN insufficient_privilege THEN
    IF position('acesso negado ao monitor de rotinas' in SQLERRM) = 0 THEN
      RAISE EXCEPTION 'FALHOU: mensagem inesperada da guarda: %', SQLERRM;
    END IF;
    RAISE NOTICE 'ok: guarda interna recusa usuario comum (%), mesmo com EXECUTE', SQLERRM;
  END;
END $$;
RESET SESSION AUTHORIZATION;
REVOKE EXECUTE ON FUNCTION public.fn_monitor_rotinas_agendadas() FROM authenticated;

-- RLS: dev e admin veem, vendedor nao ve
SELECT pg_temp.limpa();
DO $$
DECLARE jid bigint; v_start timestamptz;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('rls-teste', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  v_start := now() - interval '1 minute';
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time) VALUES (jid, 'failed', v_start, v_start + interval '1 second');
  PERFORM public.fn_monitor_rotinas_agendadas();
END $$;

SET ROLE authenticated;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
DO $$ BEGIN PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 1, 'rls: dev ativo ve o incidente'); END $$;
RESET request.jwt.claim.sub;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d2';
DO $$ BEGIN PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 1, 'rls: admin ve o incidente'); END $$;
RESET request.jwt.claim.sub;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d4';
DO $$ BEGIN PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 0, 'rls: vendedor nao ve o incidente'); END $$;
RESET request.jwt.claim.sub;
RESET ROLE;
-- 6) REPETIDO -----------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; v2 jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('repetida', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', now() - interval '3 minutes', now() - interval '3 minutes' + interval '1 second', 'ERROR: boom');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'avisos')::int = 2, 'repetido: primeira chamada avisa 2');
  v2 := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v2->>'quebras')::int = 0, 'repetido: segunda chamada sem quebra nova');
  PERFORM pg_temp.ok((v2->>'avisos')::int = 0, 'repetido: segunda chamada nao avisa de novo');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 2, 'repetido: continua com 2 notificacoes');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 1, 'repetido: continua com 1 estado');
  PERFORM pg_temp.ok((SELECT entrega_tentativas FROM public.cron_monitor_estado) = 2, 'repetido: entrega avaliada 2 vezes');
END $$;

-- 8) CANAL FORA ---------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint; e public.cron_monitor_estado%rowtype; v_falha_em timestamptz;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('canal-fora', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', now() - interval '3 minutes', now() - interval '3 minutes' + interval '1 second', 'ERROR: boom');
  v := public.fn_monitor_rotinas_agendadas();

  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.entrega_estado = 'pendente' AND e.entrega_falha_em IS NULL AND e.entrega_tentativas = 1, 'canal: recem-criado fica pendente (lease de 15 min)');
  PERFORM pg_temp.ok((v->>'entrega_pendente')::int = 1 AND (v->>'entrega_falhou')::int = 0 AND (v->>'entregues')::int = 0, 'canal: contadores pendente=1 falhou=0 entregues=0');

  UPDATE public.cron_monitor_estado SET avisado_em = now() - interval '20 minutes' WHERE jobid = jid;
  v := public.fn_monitor_rotinas_agendadas();
  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.entrega_estado = 'falhou', 'canal: sem dispatched_at e apos 15 min -> entrega falhou');
  PERFORM pg_temp.ok(e.entrega_falha_em IS NOT NULL, 'canal: entrega_falha_em preenchido');
  PERFORM pg_temp.ok(e.entrega_tentativas = 2, 'canal: tentativa contabilizada');
  v_falha_em := e.entrega_falha_em;
  PERFORM pg_temp.ok((v->>'entrega_falhou')::int = 1 AND (v->>'avisos')::int = 0, 'canal: contador entrega_falhou=1 e sem aviso duplicado');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 2, 'canal: nenhuma notificacao nova');

  v := public.fn_monitor_rotinas_agendadas();
  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.entrega_estado = 'falhou' AND e.entrega_falha_em = v_falha_em AND e.entrega_tentativas = 3, 'canal: reavaliacao mantem falhou e o instante original');

  UPDATE public.workspace_notifications SET dispatched_at = now() WHERE idempotency_key LIKE 'cron-monitor:' || jid || ':%';
  v := public.fn_monitor_rotinas_agendadas();
  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.entrega_estado = 'entregue', 'canal: dispatched_at preenchido -> entregue');
  PERFORM pg_temp.ok(e.entrega_tentativas = 4, 'canal: entrega avaliada');
  PERFORM pg_temp.ok((v->>'entregues')::int = 1 AND (v->>'entrega_falhou')::int = 0 AND (v->>'entrega_pendente')::int = 0, 'canal: contadores entregues=1');

  UPDATE public.cron_monitor_estado SET entrega_estado = 'pendente' WHERE jobid = jid;
  UPDATE public.workspace_notifications SET dispatched_at = NULL WHERE user_id = '00000000-0000-0000-0000-0000000000d2';
  v := public.fn_monitor_rotinas_agendadas();
  SELECT * INTO e FROM public.cron_monitor_estado WHERE jobid = jid;
  PERFORM pg_temp.ok(e.entrega_estado = 'falhou', 'canal: 1 de 2 despachado e lease vencido -> falhou');
  PERFORM pg_temp.ok((v->>'entregues')::int = 0 AND (v->>'entrega_falhou')::int = 1, 'canal: entregues=0 ate todos despacharem');
END $$;

-- 9) RECUPERACAO --------------------------------------------------------------------------------------
SELECT pg_temp.limpa();
DO $$
DECLARE
  v jsonb; jid bigint; r1 bigint; r2 bigint; r3 bigint; e1 public.cron_monitor_estado%rowtype; v_t3 timestamptz;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('instavel', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  PERFORM set_config('teste.eh_instavel', jid::text, false);

  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', now() - interval '50 minutes', now() - interval '50 minutes' + interval '1 second', 'ERROR: primeira queda') RETURNING runid INTO r1;
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'quebras')::int = 1 AND (v->>'avisos')::int = 2, 'recuperacao: falha gera aviso');

  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time)
  VALUES (jid, 'succeeded', now() - interval '30 minutes', now() - interval '29 minutes') RETURNING runid INTO r2;
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'recuperados')::int = 1, 'recuperacao: 1 incidente fechado');
  PERFORM pg_temp.ok((v->>'quebras')::int = 0 AND (v->>'avisos')::int = 0, 'recuperacao: nao cria quebra nem aviso ao recuperar');
  SELECT * INTO e1 FROM public.cron_monitor_estado WHERE chave = jid || ':falhou:' || r1;
  PERFORM pg_temp.ok(e1.estado = 'recuperado' AND e1.resolvido_em IS NOT NULL, 'recuperacao: estado=recuperado com resolvido_em');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 2, 'recuperacao: nao duplica notificacoes');

  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'recuperados')::int = 0 AND (v->>'avisos')::int = 0, 'recuperacao: recuperado nao conta de novo');

  v_t3 := now() - interval '10 minutes';
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', v_t3, v_t3 + interval '1 second', 'ERROR: segunda queda') RETURNING runid INTO r3;
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v->>'quebras')::int = 1 AND (v->>'avisos')::int = 2, 'recuperacao: nova falha gera aviso novo');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.cron_monitor_estado) = 2, 'recuperacao: 2 incidentes no historico');
  PERFORM pg_temp.ok((SELECT estado FROM public.cron_monitor_estado WHERE chave = jid || ':falhou:' || r1) = 'recuperado', 'recuperacao: incidente antigo permanece recuperado');
  PERFORM pg_temp.ok((SELECT estado FROM public.cron_monitor_estado WHERE chave = jid || ':falhou:' || r3) = 'aviso', 'recuperacao: novo incidente em aviso');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.workspace_notifications) = 4, 'recuperacao: 4 notificacoes no total (2 por queda)');
  PERFORM pg_temp.ok((SELECT count(DISTINCT idempotency_key) FROM public.workspace_notifications) = 4, 'recuperacao: chaves de idempotencia distintas');

  -- sucesso mais antigo que a falha nao fecha o incidente aberto
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time)
  VALUES (jid, 'succeeded', v_t3 - interval '20 minutes', v_t3 - interval '19 minutes');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((SELECT estado FROM public.cron_monitor_estado WHERE chave = jid || ':falhou:' || r3) = 'aviso', 'recuperacao: sucesso anterior a falha nao fecha o incidente');
END $$;

-- ausencia repetida nao muda de chave enquanto a rotina nao roda de novo
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint; v_start timestamptz; v1 jsonb; v2 jsonb;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('parada', '0 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  v_start := now() - interval '5 hours';
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time) VALUES (jid, 'succeeded', v_start, v_start + interval '1 minute');
  v1 := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v1->>'avisos')::int = 2, 'ausencia repetida: primeira vez avisa');
  v2 := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok((v2->>'avisos')::int = 0 AND (SELECT count(*) FROM public.cron_monitor_estado) = 1 AND (SELECT count(*) FROM public.workspace_notifications) = 2, 'ausencia repetida: segunda hora nao duplica');
END $$;
-- 10) ESTOQUE -----------------------------------------------------------------------------------------
DO $$
DECLARE v_forn text; v_spot text;
BEGIN
  SELECT prosrc INTO v_forn FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_fornecedor_parado(numeric)'::regprocedure;
  SELECT prosrc INTO v_spot FROM pg_proc WHERE oid = 'public.fn_alerta_estoque_spot_parado(numeric)'::regprocedure;
  PERFORM pg_temp.ok(v_forn LIKE '%Nenhuma mudança de saldo da%' AND v_forn LIKE '%A última mudança de saldo da%' AND v_forn LIKE '%costuma mudar uma vez por dia%' AND v_forn LIKE '%sem mudança de saldo desde%' AND v_forn LIKE '%voltou a mudar (última mudança em%', 'estoque: fornecedor fala em mudanca de saldo');
  PERFORM pg_temp.ok(position('cheg' in v_forn) = 0, 'estoque: fornecedor nao fala mais em chegada');
  PERFORM pg_temp.ok(v_spot LIKE '%Nenhuma mudanca de saldo da SPOT%' AND v_spot LIKE '%A ultima mudanca de saldo da SPOT%' AND v_spot LIKE '%sem mudanca de saldo desde%' AND v_spot LIKE '%voltou a mudar (ultima mudanca em%', 'estoque: SPOT fala em mudanca de saldo');
  PERFORM pg_temp.ok(position('cheg' in v_spot) = 0, 'estoque: SPOT nao fala mais em chegada');
  PERFORM pg_temp.ok(pg_get_function_result('public.fn_alerta_estoque_fornecedor_parado(numeric)'::regprocedure) = 'void', 'estoque: assinatura de retorno preservada');
  PERFORM public.fn_alerta_estoque_fornecedor_parado(24);
  PERFORM public.fn_alerta_estoque_spot_parado(24);
  PERFORM pg_temp.ok(true, 'estoque: as duas funcoes executam sem erro');
END $$;

-- 11) PRECO -------------------------------------------------------------------------------------------
DO $$
DECLARE v_src text; v_prod uuid; v jsonb;
BEGIN
  SELECT prosrc INTO v_src FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure;
  PERFORM pg_temp.ok(v_src LIKE '%EXCEPTION WHEN deadlock_detected THEN%' AND v_src LIKE '%v_tentativa >= 3 THEN%' AND v_src LIKE '%pg_sleep(0.5 * v_tentativa)%', 'preco: retry de deadlock ate 3 vezes com espera crescente');
  PERFORM pg_temp.ok(pg_get_functiondef('public.fn_confirmar_preco_pela_api(integer)'::regprocedure) LIKE '%p_limite integer DEFAULT 1500%', 'preco: assinatura/default preservados');
  PERFORM pg_temp.ok((SELECT prosecdef FROM pg_proc WHERE oid = 'public.fn_confirmar_preco_pela_api(integer)'::regprocedure), 'preco: continua SECURITY DEFINER');

  INSERT INTO public.products (id, is_active, is_deleted) VALUES (gen_random_uuid(), true, false) RETURNING id INTO v_prod;
  INSERT INTO public.supplier_products_raw (supplier_id, supplier_sku, product_id, updated_at)
  VALUES (gen_random_uuid(), 'SKU-TESTE', v_prod, now());
  v := public.fn_confirmar_preco_pela_api(10);
  PERFORM pg_temp.ok((v ? 'confirmados') AND (v->>'confirmados')::int = 1, 'preco: retorna confirmados e confirma 1 preco -> ' || v::text);
  v := public.fn_confirmar_preco_pela_api(10);
  PERFORM pg_temp.ok((v->>'confirmados')::int = 0, 'preco: segunda execucao nao reconfirma o mesmo preco');
END $$;

-- 12) AUTO-BLOCK --------------------------------------------------------------------------------------
DELETE FROM public.ip_access_control;
DO $$
DECLARE v_src text; n int; a text; a_exp timestamptz;
BEGIN
  SELECT prosrc INTO v_src FROM pg_proc WHERE oid = 'public.auto_block_extreme_offenders()'::regprocedure;
  PERFORM pg_temp.ok(v_src LIKE '%ON CONFLICT (ip_address, list_type) DO UPDATE%', 'autoblock: usa upsert no par unico');
  PERFORM pg_temp.ok(pg_get_function_result('public.auto_block_extreme_offenders()'::regprocedure) = 'void', 'autoblock: assinatura preservada');

  PERFORM public.auto_block_extreme_offenders();
  SELECT count(*), max(reason), max(expires_at) INTO n, a, a_exp FROM public.ip_access_control;
  PERFORM pg_temp.ok(n = 1, 'autoblock: primeiro bloqueio cria 1 linha');
  PERFORM pg_temp.ok(a = 'Auto-bloqueio: 99 ofensas em 1h', 'autoblock: motivo');
  PERFORM pg_temp.ok(a_exp > now() + interval '50 minutes', 'autoblock: expira em 1h');

  UPDATE public.ip_access_control SET expires_at = now() - interval '1 hour', reason = 'antigo';
  PERFORM public.auto_block_extreme_offenders();
  PERFORM public.auto_block_extreme_offenders();
  SELECT count(*), max(reason), max(expires_at) INTO n, a, a_exp FROM public.ip_access_control;
  PERFORM pg_temp.ok(n = 1, 'autoblock: rebloqueio nao duplica (1 linha)');
  PERFORM pg_temp.ok(a = 'Auto-bloqueio: 99 ofensas em 1h', 'autoblock: motivo atualizado');
  PERFORM pg_temp.ok(a_exp > now() + interval '50 minutes', 'autoblock: expiracao renovada');
  PERFORM pg_temp.ok((SELECT count(*) FROM public.ip_access_control WHERE ip_address = '203.0.113.7'::inet AND list_type = 'block') = 1, 'autoblock: par ip/list_type unico');
END $$;

-- 13) TOLERANCIA: exemplos da E161 (nunca inventa alarme) ---------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('* * * * *', 900::bigint), ('*/15 * * * *', 1800), ('*/10 * * * *', 1200), ('5,20,35,50 * * * *', 1800),
    ('6,36 * * * *', 3600), ('52 * * * *', 7200), ('30 * * * *', 7200), ('30 3 * * *', 93600), ('0 4 * * *', 93600),
    ('*/4 * * * *', 28800), ('@daily', 93600), ('@midnight', 93600), ('@hourly', 7200),
    ('30 3 * * 1', NULL), ('0 0 1 * *', NULL), ('0 0 * * 0', NULL), ('30 3 1 * *', NULL), ('9 1-8 * * *', NULL),
    ('30 3 * 1 *', NULL), ('@weekly', NULL), ('@reboot', NULL), ('lixo', NULL), ('', NULL), (NULL, NULL)
  ) AS t(sched, esperado) LOOP
    PERFORM pg_temp.ok(public.fn_cron_tol_secs(r.sched) IS NOT DISTINCT FROM r.esperado,
      format('tolerancia de %s = %s (veio %s)', COALESCE(r.sched, 'NULL'), COALESCE(r.esperado::text, 'NULL'), COALESCE(public.fn_cron_tol_secs(r.sched)::text, 'NULL')));
  END LOOP;
  FOR r IN SELECT * FROM (VALUES
    ('* * * * *', 60), ('*/15 * * * *', 900), ('*/10 * * * *', 600), ('5,20,35,50 * * * *', 900),
    ('6,36 * * * *', 1800), ('30 3 * * *', 86400), ('0 4 * * *', 86400), ('*/4 * * * *', 14400)
  ) AS t(sched, esperado) LOOP
    PERFORM pg_temp.ok(public.fn_cron_intervalo(r.sched) = r.esperado, format('intervalo de %s = %s (veio %s)', r.sched, r.esperado, public.fn_cron_intervalo(r.sched)));
  END LOOP;
END $$;

-- 14) VAZAMENTO: retorno do monitor nao carrega mensagem de erro nem dado pessoal ----------------------
SELECT pg_temp.limpa();
DO $$
DECLARE v jsonb; jid bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command, active) VALUES ('sem-vazamento', '30 * * * *', 'select 1', true) RETURNING jobid INTO jid;
  UPDATE cron.job SET active = false WHERE jobid = jid;
  INSERT INTO cron.job_run_details (jobid, status, start_time, end_time, return_message)
  VALUES (jid, 'failed', now() - interval '1 minute', now(), 'ERROR: segredo 987654321 email pessoa@exemplo.com');
  v := public.fn_monitor_rotinas_agendadas();
  PERFORM pg_temp.ok(v::text NOT LIKE '%segredo%' AND v::text NOT LIKE '%pessoa@exemplo%' AND v::text NOT LIKE '%987654321%', 'vazamento: retorno so traz contadores');
  PERFORM pg_temp.ok((SELECT message FROM public.workspace_notifications LIMIT 1) NOT LIKE '%987654321%', 'vazamento: digitos longos sanitizados no aviso');
END $$;

\echo 'TESTES DA LOGICA: OK'
