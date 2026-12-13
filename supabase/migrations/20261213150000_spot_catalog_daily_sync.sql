-- Migration: 20261213150000_spot_catalog_daily_sync
-- Rollback: supabase/rollbacks/20261213150000_rollback.sql
--
-- Causa (medida em producao, 2026-12-13, somente leitura):
--   O catalogo SPOT/Stricker parou de atualizar. Evidencia:
--     * max(processed_at) em supplier_products_raw do fornecedor SPOT = 2026-06-26;
--     * `cron.job` so tinha jobs de estoque/imagem para a SPOT (spot-stock-*,
--       spot-health-check-daily, spot-relink-family-images) - nenhum puxava o feed de produtos;
--     * o feed `OptionalsComplete` responde ao vivo: HTTP 200, 31.163.307 bytes, 3776 SKUs,
--       1279 ProdReference distintos. A base tem 1233 produtos (1220 ativos), portanto
--       83 produtos continuam ATIVOS no site sem existir mais no feed (descontinuados), e
--       46 referencias novas do fornecedor nunca entraram no catalogo.
--
--   Prova do mecanismo de deteccao de mudanca (transacao descartada com ROLLBACK em producao):
--   chamar insert_supplier_product_raw com o mesmo SKU e apenas Name alterado devolveu
--   status='pending' e updated_at de agora. Logo, ingerir o feed e promover os pending
--   e suficiente para propagar mudancas de cadastro.
--
-- O QUE FAZ:
--   1. spot_catalog_collect_log   - trilha append-only de cada ciclo (auth, fetch, ingest, promote, deactivate).
--   2. spot_catalog_absent_log    - historico de produto desativado/reativado por ausencia no feed.
--   3. fn_spot_catalog_promote_pending(limit) - refs com Bronze 'pending' -> fn_spot_process_ref (prata + ouro).
--   4. fn_spot_catalog_deactivate_absent(run_id, items, min_ratio) - desativa (e reativa) produto por ausencia
--      no feed, com trava de sanidade: nunca age se o feed vier menor que min_ratio da base.
--   5. fn_spot_catalog_collect_sync(force) - ciclo completo: autentica, baixa OptionalsComplete, ingere Bronze,
--      promove pending e aplica a desativacao. Guard de frescor de 20h no download (retry livre dentro da janela).
--   6. cron `spot-catalog-daily-sync` de hora em hora: o download respeita o guard de 20h; a promocao de
--      pendentes roda sempre, em lotes, para nao estourar o statement_timeout.
--
-- Cota da API (medida): OptionalsComplete = 22 leituras/dia. O guard de 20h faz no maximo 1 leitura
-- bem-sucedida por dia; AuthenticateClient e barato e ja e usado 24x/dia pelo coletor de estoque.
--
-- Seguranca: a chave nunca sai do Vault; tudo SECURITY DEFINER com search_path fixo; EXECUTE so para
-- postgres/service_role; as tabelas de log sao leitura para authenticated e escrita so pelo dono.

-- ------------------------------------------------------------------------------
-- 1. Trilha de auditoria do ciclo de catalogo
-- ------------------------------------------------------------------------------
-- soft-delete-exempt: trilha de auditoria append-only da coleta de catalogo SPOT, uma linha por fase de cada ciclo. Registro nao e editado nem apagado e a retencao e feita pelo job de limpeza, mesma natureza de spot_stock_collect_log.
CREATE TABLE IF NOT EXISTS public.spot_catalog_collect_log (
  id             bigserial PRIMARY KEY,
  run_id         uuid,
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  phase          text NOT NULL,   -- auth | fetch | ingest | promote | deactivate
  status         text NOT NULL,   -- ok | error | skipped
  http_status    int,
  net_request_id bigint,
  items_count    int,
  bytes_received int,
  result         jsonb,
  error_message  text
);

CREATE INDEX IF NOT EXISTS idx_spot_catalog_collect_log_started
  ON public.spot_catalog_collect_log (started_at DESC);

CREATE INDEX IF NOT EXISTS idx_spot_catalog_collect_log_phase
  ON public.spot_catalog_collect_log (phase, status, started_at DESC);

ALTER TABLE public.spot_catalog_collect_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spot_catalog_collect_log FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.spot_catalog_collect_log FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON public.spot_catalog_collect_log TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.spot_catalog_collect_log TO service_role;
  END IF;
END $grants$;

DROP POLICY IF EXISTS spot_catalog_collect_log_auth_read ON public.spot_catalog_collect_log;
CREATE POLICY spot_catalog_collect_log_auth_read
  ON public.spot_catalog_collect_log
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE public.spot_catalog_collect_log IS
  'Trilha de auditoria do ciclo diario de catalogo SPOT (OptionalsComplete) via pg_net. Uma linha por fase.';

-- ------------------------------------------------------------------------------
-- 2. Historico de desativacao por ausencia no feed
-- ------------------------------------------------------------------------------
-- soft-delete-exempt: historico append-only de produto desativado/reativado por ausencia no feed do fornecedor. E a prova reversivel de por que um produto saiu do site.
CREATE TABLE IF NOT EXISTS public.spot_catalog_absent_log (
  id                 bigserial PRIMARY KEY,
  run_id             uuid NOT NULL,
  supplier_reference text NOT NULL,
  action             text NOT NULL,   -- deactivated | reactivated
  detected_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_spot_catalog_absent_log_ref
  ON public.spot_catalog_absent_log (supplier_reference, detected_at DESC);

ALTER TABLE public.spot_catalog_absent_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spot_catalog_absent_log FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.spot_catalog_absent_log FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT ON public.spot_catalog_absent_log TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON public.spot_catalog_absent_log TO service_role;
  END IF;
END $grants$;

DROP POLICY IF EXISTS spot_catalog_absent_log_auth_read ON public.spot_catalog_absent_log;
CREATE POLICY spot_catalog_absent_log_auth_read
  ON public.spot_catalog_absent_log
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE public.spot_catalog_absent_log IS
  'Historico append-only de produto SPOT desativado (ou reativado) por ausencia/presenca no feed OptionalsComplete.';

-- ------------------------------------------------------------------------------
-- 3. Promocao dos refs pendentes (Bronze -> Prata -> Ouro)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_spot_catalog_promote_pending(p_limit integer DEFAULT 400)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $fn$
DECLARE
  v_sup   uuid := public.fn_resolve_supplier('STRICKER');
  v_ref   text;
  v_res   jsonb;
  v_ok    int := 0;
  v_err   int := 0;
  v_errs  jsonb := '[]'::jsonb;
  v_rest  int := 0;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 THEN
    RAISE EXCEPTION 'fn_spot_catalog_promote_pending: p_limit deve ser >= 1';
  END IF;

  FOR v_ref IN
    SELECT DISTINCT spr.raw_data->>'ProdReference' AS ref
    FROM public.supplier_products_raw spr
    WHERE spr.supplier_id = v_sup
      AND spr.status = 'pending'::public.supplier_raw_status
      AND spr.raw_data->>'ProdReference' IS NOT NULL
    ORDER BY ref
    LIMIT p_limit
  LOOP
    BEGIN
      v_res := public.fn_spot_process_ref(v_ref);
      IF COALESCE((v_res->>'success')::boolean, false) THEN
        -- Fecha o ciclo: sem isto o raw fica 'pending' para sempre e o lote
        -- reprocessa as mesmas refs todo dia. O trigger fn_spr_before_write
        -- nao descarta UPDATE que muda status e grava processed_at.
        UPDATE public.supplier_products_raw spr
           SET status = 'processed'::public.supplier_raw_status,
               processed_at = now()
         WHERE spr.supplier_id = v_sup
           AND spr.raw_data->>'ProdReference' = v_ref
           AND spr.status = 'pending'::public.supplier_raw_status;
        v_ok := v_ok + 1;
      ELSE
        v_err := v_err + 1;
        IF jsonb_array_length(v_errs) < 10 THEN
          v_errs := v_errs || jsonb_build_object('ref', v_ref, 'motivo', COALESCE(v_res->>'error', 'sem_success'));
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_err := v_err + 1;
      IF jsonb_array_length(v_errs) < 10 THEN
        v_errs := v_errs || jsonb_build_object('ref', v_ref, 'erro', SQLERRM, 'sqlstate', SQLSTATE);
      END IF;
    END;
  END LOOP;

  SELECT count(DISTINCT spr.raw_data->>'ProdReference')
    INTO v_rest
    FROM public.supplier_products_raw spr
   WHERE spr.supplier_id = v_sup
     AND spr.status = 'pending'::public.supplier_raw_status
     AND spr.raw_data->>'ProdReference' IS NOT NULL;

  RETURN jsonb_build_object(
    'promovidos', v_ok,
    'erros', v_err,
    'error_samples', v_errs,
    'limit', p_limit,
    'restantes', v_rest
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_catalog_promote_pending(integer) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_promote_pending(integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_promote_pending(integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_promote_pending(integer) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_promote_pending(integer) TO postgres;
END $grants$;

-- ------------------------------------------------------------------------------
-- 4. Desativacao/reativacao por ausencia no feed (com trava de sanidade)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_spot_catalog_deactivate_absent(
  p_run_id    uuid,
  p_items     jsonb,
  p_min_ratio numeric DEFAULT 0.9)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $fn$
DECLARE
  v_sup        uuid := public.fn_resolve_supplier('STRICKER');
  v_feed_refs  int;
  v_base_refs  int;
  v_deact      int := 0;
  v_react      int := 0;
BEGIN
  IF p_run_id IS NULL THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_run_id obrigatorio';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'fn_spot_catalog_deactivate_absent: p_items deve ser array jsonb';
  END IF;

  CREATE TEMP TABLE IF NOT EXISTS pg_temp.spot_catalog_feed_ref (ref text PRIMARY KEY) ON COMMIT DROP;
  TRUNCATE pg_temp.spot_catalog_feed_ref;

  INSERT INTO pg_temp.spot_catalog_feed_ref (ref)
  SELECT DISTINCT btrim(e.item->>'ProdReference')
  FROM jsonb_array_elements(p_items) AS e(item)
  WHERE NULLIF(btrim(e.item->>'ProdReference'), '') IS NOT NULL
  ON CONFLICT DO NOTHING;

  SELECT count(*) INTO v_feed_refs FROM pg_temp.spot_catalog_feed_ref;

  SELECT count(DISTINCT spr.raw_data->>'ProdReference') INTO v_base_refs
  FROM public.supplier_products_raw spr
  WHERE spr.supplier_id = v_sup
    AND spr.raw_data->>'ProdReference' IS NOT NULL;

  -- TRAVA: feed truncado/parcial nunca desativa catalogo. 0 de 0 tambem barra.
  IF v_base_refs > 0
     AND v_feed_refs::numeric < ceil(v_base_refs * p_min_ratio) THEN
    RETURN jsonb_build_object(
      'skipped', 'feed_truncado',
      'feed_refs', v_feed_refs,
      'base_refs', v_base_refs,
      'min_ratio', p_min_ratio);
  END IF;

  WITH alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    WHERE p.supplier_id = v_sup
      AND COALESCE(p.is_active, true)
      AND p.supplier_reference IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = false
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'deactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_deact FROM hist;

  -- Reativacao: so para produto que ESTE mecanismo desativou e que voltou ao feed.
  WITH voltaram AS (
    SELECT DISTINCT l.supplier_reference AS ref
    FROM public.spot_catalog_absent_log l
    WHERE l.action = 'deactivated'
      AND NOT EXISTS (
        SELECT 1 FROM public.spot_catalog_absent_log r
        WHERE r.action = 'reactivated'
          AND r.supplier_reference = l.supplier_reference
          AND r.detected_at > l.detected_at
      )
  ), alvo AS (
    SELECT p.id, p.supplier_reference
    FROM public.products p
    JOIN voltaram v ON v.ref = p.supplier_reference
    WHERE p.supplier_id = v_sup
      AND NOT COALESCE(p.is_active, true)
      AND EXISTS (
        SELECT 1 FROM pg_temp.spot_catalog_feed_ref f WHERE f.ref = p.supplier_reference
      )
  ), upd AS (
    UPDATE public.products p
       SET is_active = true
      FROM alvo a
     WHERE p.id = a.id
    RETURNING p.supplier_reference
  ), hist AS (
    INSERT INTO public.spot_catalog_absent_log (run_id, supplier_reference, action)
    SELECT p_run_id, upd.supplier_reference, 'reactivated' FROM upd
    RETURNING 1
  )
  SELECT count(*) INTO v_react FROM hist;

  RETURN jsonb_build_object(
    'desativados', v_deact,
    'reativados', v_react,
    'feed_refs', v_feed_refs,
    'base_refs', v_base_refs,
    'min_ratio', p_min_ratio
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_deactivate_absent(uuid, jsonb, numeric) TO postgres;
END $grants$;

-- ------------------------------------------------------------------------------
-- 5. Ciclo completo: autentica, baixa, ingere, promove e reconcilia ausentes
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_spot_catalog_collect_sync(
  p_force      boolean DEFAULT false,
  p_promote    integer DEFAULT 400)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, net, vault, pg_temp
AS $fn$
DECLARE
  v_run        uuid := gen_random_uuid();
  v_key        text;
  v_req        bigint;
  v_sc         int;
  v_body       text;
  v_token      text;
  v_payload    jsonb;
  v_items      jsonb;
  v_items_n    int;
  v_last_ok    timestamptz;
  v_ingest     jsonb;
  v_promote    jsonb;
  v_deact      jsonb := NULL;
  v_log        bigint;
  v_fresh      boolean := false;
  i            int;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_catalog_collect_sync')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  SELECT max(l.finished_at) INTO v_last_ok
  FROM public.spot_catalog_collect_log l
  WHERE l.phase = 'ingest' AND l.status = 'ok';

  v_fresh := (v_last_ok IS NOT NULL AND v_last_ok > now() - interval '20 hours');

  -- Download: no-op quando o catalogo ja foi ingerido nas ultimas 20h (salvo p_force).
  IF v_fresh AND NOT COALESCE(p_force, false) THEN
    v_promote := public.fn_spot_catalog_promote_pending(p_promote);
    RETURN jsonb_build_object(
      'skipped', 'catalogo_fresco',
      'ultimo_ok', v_last_ok,
      'promote', v_promote,
      'run_id', v_run,
      'at', now());
  END IF;

  v_key := public.fn_get_spot_access_key();
  IF v_key IS NULL OR length(v_key) = 0 THEN
    INSERT INTO public.spot_catalog_collect_log (run_id, phase, status, finished_at, error_message)
    VALUES (v_run, 'auth', 'error', now(), 'SPOT_ACCESS_KEY ausente no Vault')
    RETURNING id INTO v_log;
    RAISE EXCEPTION 'fn_spot_catalog_collect_sync: SPOT_ACCESS_KEY ausente no Vault';
  END IF;

  -- -- Fase 1: autenticacao (resposta chega no net._http_response) --
  v_req := net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/AuthenticateClient?accessKey=' || v_key,
    timeout_milliseconds := 30000);

  v_sc := NULL; v_body := NULL;
  FOR i IN 1..45 LOOP
    SELECT r.status_code, r.content INTO v_sc, v_body
    FROM net._http_response r WHERE r.id = v_req;
    EXIT WHEN FOUND;
    PERFORM pg_sleep(1);
  END LOOP;

  v_token := NULL;
  IF v_sc = 200 AND v_body IS NOT NULL THEN
    BEGIN
      v_token := (v_body::jsonb)->>'Token';
    EXCEPTION WHEN OTHERS THEN
      v_token := NULL;
    END;
  END IF;

  IF v_token IS NULL OR length(v_token) < 8 THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received, error_message)
    VALUES (v_run, 'auth', 'error', now(), v_sc, v_req, length(COALESCE(v_body, '')),
            'autenticacao recusada: HTTP ' || COALESCE(v_sc::text, 'sem resposta')
            || ' ' || left(COALESCE(v_body, ''), 200))
    RETURNING id INTO v_log;
    RETURN jsonb_build_object('run_id', v_run, 'error', 'auth', 'http_status', v_sc, 'at', now());
  END IF;

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received)
  VALUES (v_run, 'auth', 'ok', now(), v_sc, v_req, length(v_body));

  -- -- Fase 2: download do feed-mae (OptionalsComplete, ~31 MB) --
  v_req := net.http_get(
    url                  := 'https://ws.spotgifts.com.br/api/v1SSL/OptionalsComplete?token=' || v_token || '&lang=PT',
    timeout_milliseconds := 180000);

  v_sc := NULL; v_body := NULL;
  FOR i IN 1..300 LOOP
    SELECT r.status_code, r.content INTO v_sc, v_body
    FROM net._http_response r WHERE r.id = v_req;
    EXIT WHEN FOUND;
    PERFORM pg_sleep(1);
  END LOOP;

  v_payload := NULL;
  IF v_sc = 200 AND v_body IS NOT NULL THEN
    BEGIN
      v_payload := v_body::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_payload := NULL;
    END;
  END IF;

  IF v_payload IS NULL
     OR jsonb_typeof(v_payload->'OptionalsComplete') IS DISTINCT FROM 'array'
     OR COALESCE((v_payload->>'ErrorCode')::int, 0) <> 0 THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, http_status, net_request_id, bytes_received, error_message)
    VALUES (v_run, 'fetch', 'error', now(), v_sc, v_req, length(COALESCE(v_body, '')),
            'payload de catalogo invalido: HTTP ' || COALESCE(v_sc::text, 'sem resposta')
            || ' ErrorCode=' || COALESCE(v_payload->>'ErrorCode', '?')
            || ' ' || left(COALESCE(v_body, ''), 200))
    RETURNING id INTO v_log;
    RETURN jsonb_build_object('run_id', v_run, 'error', 'fetch', 'http_status', v_sc, 'at', now());
  END IF;

  v_items   := v_payload->'OptionalsComplete';
  v_items_n := jsonb_array_length(v_items);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, http_status, net_request_id, items_count, bytes_received, result)
  VALUES (v_run, 'fetch', 'ok', now(), v_sc, v_req, v_items_n, length(v_body),
          jsonb_build_object('count_reported', v_payload->>'Count', 'language', v_payload->>'Language'));

  -- -- Fase 3: Bronze (hash decide o que volta para 'pending') --
  v_ingest := public.fn_ingest_bronze_batch('STRICKER', 'products', v_run, v_items);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, items_count, result)
  VALUES (v_run, 'ingest', 'ok', now(), v_items_n, v_ingest)
  RETURNING id INTO v_log;

  -- -- Fase 4: pendentes -> Prata + Ouro --
  v_promote := public.fn_spot_catalog_promote_pending(p_promote);

  INSERT INTO public.spot_catalog_collect_log
    (run_id, phase, status, finished_at, result)
  VALUES (v_run, 'promote', 'ok', now(), v_promote);

  -- -- Fase 5: produto ausente do feed = descontinuado no fornecedor --
  BEGIN
    v_deact := public.fn_spot_catalog_deactivate_absent(v_run, v_items, 0.9);

    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, result)
    VALUES (v_run, 'deactivate', CASE WHEN v_deact ? 'skipped' THEN 'skipped' ELSE 'ok' END, now(), v_deact);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.spot_catalog_collect_log
      (run_id, phase, status, finished_at, error_message)
    VALUES (v_run, 'deactivate', 'error', now(), SQLERRM);
  END;

  RETURN jsonb_build_object(
    'run_id', v_run,
    'feed_count', v_items_n,
    'ingest', v_ingest,
    'promote', v_promote,
    'deactivate', v_deact,
    'at', now());
END;
$fn$;

REVOKE ALL ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) TO postgres;
END $grants$;

COMMENT ON FUNCTION public.fn_spot_catalog_collect_sync(boolean, integer) IS
  'Ciclo diario do catalogo SPOT: autentica, baixa OptionalsComplete, ingere Bronze, promove pendentes e reconcilia produtos ausentes. Guard de frescor de 20h no download.';

-- ------------------------------------------------------------------------------
-- 6. Agendamento: hora em hora; o download respeita o guard de 20h
-- ------------------------------------------------------------------------------
DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'spot-catalog-daily-sync';

  PERFORM cron.schedule(
    'spot-catalog-daily-sync',
    '15 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(311214::bigint, 'SELECT public.fn_spot_catalog_collect_sync();', 900000, 'spot-catalog-sync');$cmd$
  );
END $sched$;
