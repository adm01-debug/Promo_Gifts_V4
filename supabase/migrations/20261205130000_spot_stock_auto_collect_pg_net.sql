-- Migration: 20261205130000_spot_stock_auto_collect_pg_net
-- Rollback: supabase/rollbacks/20261205130000_rollback.sql
--
-- Causa (medida em producao, 2026-12-05):
--   O estoque SPOT ficou congelado em 2026-06-23 porque a coleta era feita
--   exclusivamente pelo workflow n8n "SPOT - ATUALIZACAO ESTOQUE"
--   (xOzV2EOv3uJUgKyJ), que parou. O cron `spot-stock-fast-sync` (jobid 265)
--   fazia a coisa certa — recusava propagar estoque velho — e por isso acumulou
--   101 falhas em 7 dias. Nenhuma funcao do banco buscava estoque da API.
--
--   Diagnostico: a credencial `SPOT_ACCESS_KEY` no Vault esta VIVA. A API
--   responde em `GET /api/v1SSL/AuthenticateClient?accessKey=<K>` (token de
--   sessao) e `GET /api/v1SSL/stocks?token=<T>&lang=PT` (3.776 SKUs, ~1,1 MB).
--   Chamando `fn_import_stock_from_spot` com o payload completo, 3.468 SKUs
--   foram atualizados, 0 erros, e o cron 265 voltou a passar.
--
-- Correcao: coleta nativa no banco, sem n8n e sem segredo no codigo.
--   1. tabela `spot_stock_collect_log` — uma linha por tentativa, com request_id
--      do pg_net, resultado da importacao e erro. Serve de trilha de auditoria.
--   2. `fn_spot_stock_collect_dispatch()` — autentica, guarda o request_id e
--      respeita o limite da API.
--   3. `fn_spot_stock_collect_harvest()` — consome net._http_response e chama
--      fn_import_stock_from_spot com o payload recebido.
--   4. crons horarios: dispatch `5 * * * *`, harvest `25 * * * *`.
--
-- Limites da API SPOT (docs/SPOT_API_MCP_ANALISE_EXAUSTIVA.md):
--   96 leituras de `stocks` por dia. 24/dia cabe com folga (25% da cota).
--   Timeout da resposta: a leitura de ~1,1 MB levou ~3s no teste.
--
-- Seguranca: a chave nunca sai do Vault para o codigo; as funcoes sao
-- SECURITY DEFINER (precisam ler net._http_response e o Vault), search_path
-- fixo, e EXECUTE restrito a service_role/postgres. Nenhuma role de frontend
-- pode disparar coleta.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Trilha de auditoria da coleta
-- ─────────────────────────────────────────────────────────────────────────────
-- soft-delete-exempt: trilha de auditoria append-only da coleta SPOT, uma linha por fase de cada ciclo horario. Registro nao e editado nem apagado e a retencao e feita pelo job de limpeza, mesma natureza de spot_health_log.
CREATE TABLE IF NOT EXISTS public.spot_stock_collect_log (
  id            bigserial PRIMARY KEY,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  phase         text NOT NULL,                 -- auth | stocks | import | harvest
  status        text NOT NULL,                 -- ok | pending | error | skipped
  http_status   int,
  net_request_id bigint,
  items_count   int,
  bytes_received int,
  import_result jsonb,
  error_message text
);

CREATE INDEX IF NOT EXISTS idx_spot_stock_collect_log_started
  ON public.spot_stock_collect_log (started_at DESC);

-- Mesmo padrao de spot_health_log: RLS ligada, leitura para a equipe,
-- escrita so pelo dono da tabela (as funcoes SECURITY DEFINER). Sem `anon`.
ALTER TABLE public.spot_stock_collect_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spot_stock_collect_log FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.spot_stock_collect_log FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON public.spot_stock_collect_log TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.spot_stock_collect_log TO service_role;
  END IF;
END $grants$;

DROP POLICY IF EXISTS spot_stock_collect_log_auth_read ON public.spot_stock_collect_log;
CREATE POLICY spot_stock_collect_log_auth_read
  ON public.spot_stock_collect_log
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE public.spot_stock_collect_log IS
  'Trilha de auditoria da coleta horaria de estoque SPOT via pg_net. Uma linha por fase (auth, stocks, harvest).';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Dispatch: autentica na API SPOT e agenda a leitura de stocks
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_dispatch()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, vault
AS $fn$
DECLARE
  v_key        text;
  v_req        bigint;
  v_log_id     bigint;
  v_last_ok    timestamptz;
  v_pending    boolean;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_dispatch')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- Nao empilha coleta: se qualquer fase anterior ainda espera resposta do
  -- pg_net, nao dispara outra. O harvest (:25) processa a anterior antes.
  SELECT EXISTS (
    SELECT 1 FROM public.spot_stock_collect_log
    WHERE phase IN ('auth', 'stocks') AND status = 'pending'
      AND started_at > now() - interval '30 minutes'
  ) INTO v_pending;

  IF v_pending THEN
    RETURN jsonb_build_object('skipped', 'coleta_anterior_pendente', 'at', now());
  END IF;

  v_key := public.fn_get_spot_access_key();

  IF v_key IS NULL OR length(v_key) = 0 THEN
    INSERT INTO public.spot_stock_collect_log (phase, status, error_message)
    VALUES ('auth', 'error', 'SPOT_ACCESS_KEY ausente no Vault')
    RETURNING id INTO v_log_id;
    RAISE EXCEPTION 'fn_spot_stock_collect_dispatch: SPOT_ACCESS_KEY ausente no Vault';
  END IF;

  -- A API responde o token de sessao no corpo: {"Token":"<32 hex>"}.
  -- O pg_net entrega a resposta de forma assincrona; o token e lido no harvest.
  SELECT net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
    timeout_milliseconds := 15000
  ) INTO v_req;

  INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
  VALUES ('auth', 'pending', v_req)
  RETURNING id INTO v_log_id;

  RETURN jsonb_build_object(
    'dispatched', 'auth',
    'request_id', v_req,
    'log_id', v_log_id,
    'at', now()
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_dispatch() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_dispatch() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_dispatch() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_dispatch() TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_dispatch() TO postgres;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Harvest: le a resposta do pg_net e importa o estoque
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_harvest()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, vault
AS $fn$
DECLARE
  rec            record;
  v_sc           int;
  v_body         text;
  v_token        text;
  v_payload      jsonb;
  v_items        int;
  v_req          bigint;
  v_import       jsonb;
  v_auth_ok      int := 0;
  v_auth_err     int := 0;
  v_stocks_ok    int := 0;
  v_stocks_err   int := 0;
  v_wait         int := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_harvest')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- ── Fase 1: respostas de autenticacao pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'auth' AND l.status = 'pending'
      AND l.started_at > now() - interval '60 minutes'
    ORDER BY l.id
    LIMIT 5
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_token := NULL;
    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        v_token   := v_payload->>'Token';
      EXCEPTION WHEN OTHERS THEN
        v_token := NULL;
      END;
    END IF;

    IF v_token IS NULL OR length(v_token) < 8 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          error_message = 'autenticacao recusada: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_auth_err := v_auth_err + 1;
      CONTINUE;
    END IF;

    UPDATE public.spot_stock_collect_log
    SET status = 'ok', finished_at = now(), http_status = v_sc,
        bytes_received = length(v_body)
    WHERE id = rec.log_id;
    v_auth_ok := v_auth_ok + 1;

    -- Leitura de estoque com o token de sessao
    SELECT net.http_get(
      url                  := 'https://ws.spotgifts.com.br/api/v1SSL/stocks?token=' || v_token || '&lang=PT',
      timeout_milliseconds := 60000
    ) INTO v_req;

    INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
    VALUES ('stocks', 'pending', v_req);
  END LOOP;

  -- ── Fase 2: respostas de estoque pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'stocks' AND l.status = 'pending'
      AND l.started_at > now() - interval '60 minutes'
    ORDER BY l.id
    LIMIT 3
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_payload := NULL;
    v_items   := 0;

    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        IF jsonb_typeof(v_payload->'Stocks') = 'array' THEN
          v_items := jsonb_array_length(v_payload->'Stocks');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_payload := NULL;
      END;
    END IF;

    IF v_payload IS NULL OR v_items = 0 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          items_count = v_items,
          error_message = 'payload de estoque invalido: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
      CONTINUE;
    END IF;

    -- Importacao real: bronze -> VSS -> product_variants
    v_import := public.fn_import_stock_from_spot(v_payload->'Stocks');

    UPDATE public.spot_stock_collect_log
    SET status = 'ok', finished_at = now(), http_status = v_sc,
        bytes_received = length(v_body), items_count = v_items,
        import_result = v_import
    WHERE id = rec.log_id;
    v_stocks_ok := v_stocks_ok + 1;

    -- Fecha a cadeia: apos importar, propaga bronze -> gold sem esperar o cron.
    BEGIN
      PERFORM public.fn_spot_stock_fast_sync();
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, error_message)
      VALUES ('import', 'error', now(), 'fn_spot_stock_fast_sync: ' || SQLERRM);
    END;
  END LOOP;

  -- Respostas antigas de servidor ficam marcadas para nao travar a fila
  UPDATE public.spot_stock_collect_log
  SET status = 'error', finished_at = now(),
      error_message = COALESCE(error_message, 'sem resposta do pg_net (timeout)')
  WHERE status = 'pending'
    AND started_at < now() - interval '60 minutes';

  RETURN jsonb_build_object(
    'auth_ok', v_auth_ok,
    'auth_err', v_auth_err,
    'stocks_ok', v_stocks_ok,
    'stocks_err', v_stocks_err,
    'waiting', v_wait,
    'at', now()
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_stock_collect_harvest() FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_harvest() TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_stock_collect_harvest() TO postgres;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Agendamento horario
--    dispatch :05  → autentica e enfileira stocks
--    harvest  :25  → consome, importa e propaga
--    O cron 265 (spot-stock-fast-sync :40) segue como rede de seguranca.
-- ─────────────────────────────────────────────────────────────────────────────
DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job
   WHERE jobname IN ('spot-stock-collect-dispatch', 'spot-stock-collect-harvest');

  PERFORM cron.schedule(
    'spot-stock-collect-dispatch',
    '5 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(112::bigint, 'SELECT public.fn_spot_stock_collect_dispatch();', 44000, 'spot-collect-dispatch');$cmd$
  );

  PERFORM cron.schedule(
    'spot-stock-collect-harvest',
    '25 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(113::bigint, 'SELECT public.fn_spot_stock_collect_harvest();', 120000, 'spot-collect-harvest');$cmd$
  );
END $sched$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Search_path das funcoes no formato aceito pelo projeto
--    pg_catalog primeiro (nunca resolve por objeto de usuario), public e
--    net/vault para as dependencias reais, e pg_temp por ultimo (E066).
-- ─────────────────────────────────────────────────────────────────────────────
ALTER FUNCTION public.fn_spot_stock_collect_dispatch() SET search_path = pg_catalog, public, net, vault, pg_temp;
ALTER FUNCTION public.fn_spot_stock_collect_harvest()  SET search_path = pg_catalog, public, net, vault, pg_temp;
