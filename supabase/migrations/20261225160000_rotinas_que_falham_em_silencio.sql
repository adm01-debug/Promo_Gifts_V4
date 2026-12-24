-- Migration: 20261225160000_rotinas_que_falham_em_silencio
-- Rollback: supabase/rollbacks/20261225160000_rollback.sql
--
-- Tres rotinas agendadas falham em toda execucao (medido em producao, 15/12/2026, somente leitura):
--   1. process-queue (a cada 10 min): a edge devolve 500 em 144 de 144 chamadas por dia. Em
--      process_notifications_queue o DELETE final usa created_at sem qualificar, e created_at tambem e coluna
--      de retorno da funcao: "column reference created_at is ambiguous". 2.223 avisos sem entrega confirmada.
--      O DELETE apagava por idade (lido ha mais de 90 dias) e nunca chegou a rodar; sai, porque aviso e
--      historico e nao se apaga por idade.
--   2. check-dead-letters-daily: fn_check_dead_letters filtra created_at, que nao existe em
--      crm_callback_events (a coluna e received_at). Hoje ha 62 retornos do CRM com erro em 111, sem alerta.
--   3. ci-vitality-monitor: CI_VITALITY_SECRET existe no Vault (20261224170000) mas nao esta na lista aceita
--      por get_edge_function_secret. (A edge ainda precisa ser publicada por deploy-edge-functions.yml.)
--
-- Assinaturas, search_path e permissoes nao mudam (CREATE OR REPLACE preserva a ACL).

DO $deriva$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.process_notifications_queue(integer)', '282efc7263a4e9e3e0a6387d2511635d'),
    ('public.fn_check_dead_letters(integer)',       '1e2e3c304315fcfd391712eb121cfa56'),
    ('public.get_edge_function_secret(text)',       '51fccd335d5995a10c5295d43fc14376')
  ) AS t(fn, esperado) LOOP
    IF (SELECT md5(prosrc) FROM pg_proc WHERE oid = r.fn::regprocedure) <> r.esperado THEN
      RAISE EXCEPTION 'deriva: o corpo de % em producao difere do esperado (%)', r.fn, r.esperado;
    END IF;
  END LOOP;
END
$deriva$;

DO $mig$
DECLARE
  v_def text;
  v_ini int;
  v_fim int;
BEGIN
  -- 1. tira o DELETE por idade (trecho do comentario "-- Purge" ate o END final)
  v_def := pg_get_functiondef('public.process_notifications_queue(integer)'::regprocedure);
  v_ini := position('  -- Purge confirmed-delivered notifications' in v_def);
  v_fim := position(E'INTERVAL ''90 days'';\n' in v_def) + length(E'INTERVAL ''90 days'';\n');
  IF v_ini = 0 OR v_fim <= v_ini + 20 THEN
    RAISE EXCEPTION 'trecho do DELETE nao encontrado';
  END IF;
  EXECUTE left(v_def, v_ini - 1) || substr(v_def, v_fim);

  -- 2. coluna certa
  v_def := pg_get_functiondef('public.fn_check_dead_letters(integer)'::regprocedure);
  IF length(v_def) - length(replace(v_def, 'AND created_at >=', '')) <> length('AND created_at >=') THEN
    RAISE EXCEPTION 'filtro created_at nao encontrado exatamente uma vez';
  END IF;
  EXECUTE replace(v_def, 'AND created_at >=', 'AND received_at >=');

  -- 3. nome novo na lista aceita.
  -- Ancorado em 'XBZ_IMAGE_UPLOADER_CRON_SECRET' (ultimo item da allowlist vigente desde
  -- 20261027233000); 'ASIA_INGESTION_CRON_SECRET' foi removido por 20261027230000_cleanup e nao
  -- serve de ancora. Idempotente: se CI_VITALITY_SECRET ja esta na lista, nao faz nada.
  v_def := pg_get_functiondef('public.get_edge_function_secret(text)'::regprocedure);
  IF position('''CI_VITALITY_SECRET''' in v_def) > 0 THEN
    RAISE NOTICE 'CI_VITALITY_SECRET ja esta na allowlist (mantido)';
  ELSE
    IF length(v_def) - length(replace(v_def, '''XBZ_IMAGE_UPLOADER_CRON_SECRET''', '')) <> length('''XBZ_IMAGE_UPLOADER_CRON_SECRET''') THEN
      RAISE EXCEPTION 'ancora XBZ_IMAGE_UPLOADER_CRON_SECRET nao encontrada exatamente uma vez na allowlist';
    END IF;
    EXECUTE replace(v_def, '''XBZ_IMAGE_UPLOADER_CRON_SECRET''', E'''XBZ_IMAGE_UPLOADER_CRON_SECRET'',\n    ''CI_VITALITY_SECRET''');
  END IF;
END
$mig$;
