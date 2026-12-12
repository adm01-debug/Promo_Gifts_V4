-- Migration: 20261209100000_imagens_fila_quarentena_cron_xbz_alerta
-- Rollback: supabase/rollbacks/20261209100000_rollback.sql
-- Pacote F1.3 (doc 18, I1/I5/I6). Só o banco: o upload para o Cloudflare continua sendo feito
-- pelo Worker `cloudflare-deploy-mcp` via pg_net; nada aqui chama a Cloudflare.
--
-- Causa (medida em produção, 2026-12-08, SELECT):
--   * `asia_image_import_queue`: 9 itens em `uploading`, um com 6.761 tentativas, `last_error` vazio.
--     `fn_asia_recover_stale_queue` devolvia `uploading` parado >5 min para `pending` SEM olhar
--     `attempts` e SEM gravar erro; o dispatch soma 1 tentativa a cada volta. Laço sem fim.
--   * Os dois ciclos (`fn_asia_run_image_cycle` / `fn_xbz_run_image_cycle`) despachavam o
--     `net.http_post`, dormiam 50-60 s e colhiam a resposta NA MESMA transação. O pg_net só envia a
--     requisição depois do COMMIT; a colheita da mesma transação nunca via resposta, o
--     `asia_upload_mapping` virava `stale` (18.075 linhas `stale`, 0 colhidas desde jun/2026) e o cron
--     dizia "succeeded". (Inferido do comportamento do pg_net; a resposta de produção expirou, TTL 6 h.)
--   * `xbz_gallery_staging`: 802 `pending` desde 30/07 e 50 `uploading` desde 23/06. Existe a função que
--     processa (`fn_xbz_run_image_cycle`), mas nenhum cron a chama.
--   * Nada acusa a esteira parada: 9 crons de imagem "succeeded" todo dia sem entrar imagem desde 10/07.
--
-- Correção:
--   1. Quarentena. Status novo `quarantine` nas duas filas (CHECK ampliado; nada é apagado). Passou de
--      5 tentativas sem resposta -> `quarantine` com o motivo em `last_error` / `error_message`
--      (inclui a mensagem do pg_net quando existe). As 9 linhas da Asia em laço vão para `quarantine`.
--   2. Ciclo sem espera: colhe (respostas do envio anterior, já commitado) -> recupera parados ->
--      despacha. Mesma assinatura (p_wait_seconds fica, sem efeito). Colher ANTES de recuperar evita
--      marcar como `stale` uma resposta que ainda ia ser colhida.
--   3. Cron `xbz-image-cycle` (15 em 15 min, 01-08h UTC) liga `fn_xbz_run_image_cycle`. NÃO se liga
--      `fn_xbz_populate_images_from_site`: ela grava `url_cdn = url do fornecedor` (a origem do hotlink, I3).
--   4. Alarme de esteira parada: `fn_image_pipeline_freshness(p_days)` mede, por esteira, há quantos
--      dias não entra imagem E se há trabalho esperando; `fn_image_freshness_watchdog` falha (RAISE) se
--      houver esteira parada, e o cron `image-freshness-watchdog` (15 em 15 min) registra `failed` em
--      `cron.job_run_details`, que a view `v_system_alerts` (CRON_FAIL_RECENT, critical) já lê.
--      O alarme é um cron à parte (e não um RAISE dentro dos crons de trabalho) porque o RAISE desfaria
--      na mesma transação o próprio trabalho do cron.
--
-- Segurança: funções SECURITY DEFINER, search_path 'public','pg_temp', EXECUTE só service_role/postgres
-- (a de consulta também a `authenticated`, com checagem de admin). Sem tabela nova, sem DELETE/DROP de dado.

-- 1. Status `quarantine` nas duas filas ---------------------------------------------------------
ALTER TABLE public.asia_image_import_queue DROP CONSTRAINT IF EXISTS asia_image_import_queue_status_check;
ALTER TABLE public.asia_image_import_queue ADD CONSTRAINT asia_image_import_queue_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'uploading'::text, 'done'::text, 'error'::text, 'skipped'::text, 'quarantine'::text]));

ALTER TABLE public.xbz_gallery_staging DROP CONSTRAINT IF EXISTS chk_status;
ALTER TABLE public.xbz_gallery_staging ADD CONSTRAINT chk_status
  CHECK (status = ANY (ARRAY['pending'::text, 'uploading'::text, 'uploaded'::text, 'promoted'::text, 'error'::text, 'skipped'::text, 'quarantine'::text]));

-- 2. Asia: recuperação com teto de tentativas e erro registrado ---------------------------------
CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_attempts CONSTANT integer := 5;
  v_quarantined integer; v_err_quar integer; v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  -- Parado em uploading, já na tentativa limite -> quarentena, com o motivo.
  UPDATE public.asia_image_import_queue q
     SET status = 'quarantine',
         last_error = left(format('quarentena: %s tentativas sem resposta do uploader (limite %s); ultimo envio %s; pg_net: %s',
                      q.attempts, c_max_attempts, q.updated_at,
                      COALESCE((SELECT left(COALESCE(r.error_msg, 'http ' || r.status_code::text), 120)
                                  FROM public.asia_upload_mapping m
                                  JOIN net._http_response r ON r.id = m.request_id
                                 WHERE m.queue_id = q.id
                                 ORDER BY m.created_at DESC LIMIT 1), 'sem resposta registrada')), 500),
         updated_at = now()
   WHERE q.status = 'uploading' AND q.updated_at < now() - INTERVAL '5 minutes'
     AND q.attempts >= c_max_attempts;
  GET DIAGNOSTICS v_quarantined = ROW_COUNT;

  -- Parado em uploading, ainda com tentativas -> volta para pending, registrando por quê.
  UPDATE public.asia_image_import_queue
     SET status = 'pending',
         last_error = left(format('sem resposta do uploader em 5 min (tentativa %s de %s)', attempts, c_max_attempts), 500),
         updated_at = now()
   WHERE status = 'uploading' AND updated_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Erro com tentativas sobrando -> nova tentativa; sem sobrar -> quarentena (o erro já está gravado).
  UPDATE public.asia_image_import_queue
     SET status = 'pending', updated_at = now()
   WHERE status = 'error' AND attempts < c_max_attempts;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  UPDATE public.asia_image_import_queue
     SET status = 'quarantine', last_error = left('quarentena: ' || COALESCE(last_error, 'erro sem mensagem'), 500), updated_at = now()
   WHERE status = 'error' AND attempts >= c_max_attempts;
  GET DIAGNOSTICS v_err_quar = ROW_COUNT;
  v_quarantined := v_quarantined + v_err_quar;

  UPDATE public.asia_upload_mapping SET status = 'stale'
   WHERE status = 'pending' AND created_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object('queue_recovered', v_recovered, 'errors_retried', v_retried,
                            'quarantined', v_quarantined, 'mapping_stale', v_mapping_stale);
END;
$function$;

-- 3. XBZ: o mesmo teto, contando em retry_count ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_xbz_recover_stale()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_attempts CONSTANT integer := 5;
  v_quarantined integer; v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  UPDATE public.xbz_gallery_staging g
     SET status = 'quarantine', retry_count = COALESCE(g.retry_count, 0) + 1,
         error_message = left(format('quarentena: %s tentativas sem resposta do uploader (limite %s); pg_net: %s',
                         COALESCE(g.retry_count, 0) + 1, c_max_attempts,
                         COALESCE((SELECT left(COALESCE(r.error_msg, 'http ' || r.status_code::text), 120)
                                     FROM public.xbz_upload_mapping m
                                     JOIN net._http_response r ON r.id = m.request_id
                                    WHERE m.staging_id = g.id
                                    ORDER BY m.created_at DESC LIMIT 1), 'sem resposta registrada')), 500),
         updated_at = now()
   WHERE g.status = 'uploading' AND g.updated_at < now() - INTERVAL '5 minutes'
     AND COALESCE(g.retry_count, 0) + 1 >= c_max_attempts;
  GET DIAGNOSTICS v_quarantined = ROW_COUNT;

  UPDATE public.xbz_gallery_staging
     SET status = 'pending', retry_count = COALESCE(retry_count, 0) + 1,
         error_message = left(format('sem resposta do uploader em 5 min (tentativa %s de %s)', COALESCE(retry_count, 0) + 1, c_max_attempts), 500),
         updated_at = now()
   WHERE status = 'uploading' AND updated_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  UPDATE public.xbz_gallery_staging
     SET status = 'pending', error_message = NULL, updated_at = now()
   WHERE status = 'error'
     AND COALESCE(retry_count, 0) < 3
     AND error_message NOT ILIKE '%404%'
     AND error_message NOT ILIKE '%not found%'
     AND error_message NOT ILIKE '%permanent%';
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  UPDATE public.xbz_upload_mapping SET status = 'stale'
   WHERE status = 'pending' AND created_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object('staging_recovered', v_recovered, 'errors_retried', v_retried,
                            'quarantined', v_quarantined, 'mapping_stale', v_mapping_stale);
END $function$;

-- 4. Ciclos sem espera dentro da transação --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
-- p_wait_seconds é mantido só por compatibilidade: o pg_net envia depois do COMMIT, então esperar aqui
-- não adianta. A resposta deste despacho é colhida no INÍCIO do próximo ciclo.
DECLARE
  v_harvest jsonb; v_stale jsonb; v_dispatch jsonb;
BEGIN
  IF NOT pg_try_advisory_xact_lock(74108913) THEN
    RETURN jsonb_build_object('status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending'));
  END IF;

  v_harvest := public.fn_asia_harvest_queue_batch();
  v_stale   := public.fn_asia_recover_stale_queue();

  IF (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending') = 0 THEN
    RETURN jsonb_build_object('status', 'no_pending', 'harvest', v_harvest, 'stale', v_stale);
  END IF;

  v_dispatch := public.fn_asia_dispatch_queue_batch(p_limit);

  RETURN jsonb_build_object('status', 'ok', 'dispatched', v_dispatch->>'dispatched',
    'harvest', v_harvest, 'stale', v_stale,
    'pending_queue', (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending'));
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_xbz_run_image_cycle(p_limit integer DEFAULT 50, p_wait_seconds integer DEFAULT 50)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
-- Ver fn_asia_run_image_cycle: sem espera; colhe o despacho anterior, recupera parados, despacha.
DECLARE
  v_harvest jsonb; v_stale jsonb; v_dispatch jsonb;
BEGIN
  IF NOT pg_try_advisory_xact_lock(74108912) THEN
    RETURN jsonb_build_object('status', 'skipped_already_running',
      'pending_staging', (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status = 'pending'));
  END IF;

  v_harvest := public.fn_xbz_harvest_image_batch();
  v_stale   := public.fn_xbz_recover_stale();

  IF (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status = 'pending') = 0 THEN
    RETURN jsonb_build_object('status', 'no_pending', 'harvest', v_harvest, 'stale_result', v_stale);
  END IF;

  v_dispatch := public.fn_xbz_dispatch_image_batch(p_limit);

  RETURN jsonb_build_object('status', 'ok', 'dispatched', v_dispatch->>'dispatched',
    'harvest', v_harvest, 'stale_result', v_stale,
    'pending_staging', (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status = 'pending'),
    'uploading', (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status = 'uploading'));
END $function$;

-- 5. As linhas da Asia que já estão em laço vão para a quarentena (nada é apagado) ------------------
UPDATE public.asia_image_import_queue
   SET status = 'quarantine',
       last_error = left(format('quarentena (migration 20261209100000): %s tentativas sem resposta do uploader e sem erro registrado; laco detectado em 2026-12-08', attempts), 500)
 WHERE status IN ('uploading', 'pending') AND attempts >= 5;

-- 6. Alarme: esteira de imagem parada -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_image_pipeline_freshness(p_days integer DEFAULT 3)
RETURNS TABLE (pipeline text, last_new_image_at timestamptz, days_since numeric, pending_work bigint, quarantined bigint, stale boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF session_user NOT IN ('postgres', 'supabase_admin')
     AND COALESCE((SELECT auth.role()), '') <> 'service_role'
     AND NOT public.has_role((SELECT auth.uid()), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'fn_image_pipeline_freshness: acesso negado' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH ult AS (
    SELECT upper(source_supplier) AS forn, max(created_at) AS ts
      FROM public.product_images GROUP BY 1
  ),
  base AS (
    SELECT 'asia'::text AS pipeline,
           (SELECT ts FROM ult WHERE forn = 'ASIA') AS ts,
           (SELECT count(*) FROM public.asia_image_import_queue WHERE status IN ('pending', 'uploading')) AS work,
           (SELECT count(*) FROM public.asia_image_import_queue WHERE status = 'quarantine') AS quar
    UNION ALL
    SELECT 'xbz',
           (SELECT ts FROM ult WHERE forn = 'XBZ'),
           (SELECT count(*) FROM public.xbz_gallery_staging g JOIN public.products p ON p.id = g.product_id AND p.is_active
             WHERE g.status IN ('pending', 'uploading') AND g.cf_custom_id IS NOT NULL AND g.source_url IS NOT NULL),
           (SELECT count(*) FROM public.xbz_gallery_staging WHERE status = 'quarantine')
    UNION ALL
    SELECT 'catalogo',
           (SELECT max(created_at) FROM public.product_images),
           (SELECT count(*) FROM public.products p
             WHERE p.is_active AND NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p.id AND i.is_active)),
           0::bigint
  )
  SELECT b.pipeline, b.ts,
         round(EXTRACT(epoch FROM (now() - b.ts)) / 86400, 1),
         b.work, b.quar,
         (b.work > 0 AND (b.ts IS NULL OR b.ts < now() - make_interval(days => p_days)))
    FROM base b
   ORDER BY b.pipeline;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_image_freshness_watchdog(p_days integer DEFAULT 3)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_msg text;
BEGIN
  IF session_user NOT IN ('postgres', 'supabase_admin') AND COALESCE((SELECT auth.role()), '') <> 'service_role' THEN
    RAISE EXCEPTION 'fn_image_freshness_watchdog: acesso negado' USING ERRCODE = '42501';
  END IF;

  SELECT string_agg(format('%s: ultima imagem nova %s (%s dias), %s esperando, %s em quarentena', f.pipeline,
                           COALESCE(f.last_new_image_at::text, 'nunca'), COALESCE(f.days_since::text, '?'), f.pending_work, f.quarantined), '; ')
    INTO v_msg
    FROM public.fn_image_pipeline_freshness(p_days) f
   WHERE f.stale;

  IF v_msg IS NOT NULL THEN
    RAISE EXCEPTION 'IMAGE_PIPELINE_STALE (sem imagem nova ha mais de % dias): %', p_days, v_msg;
  END IF;
  RETURN format('OK: nenhuma esteira de imagem parada (limite %s dias)', p_days);
END;
$function$;

COMMENT ON FUNCTION public.fn_image_freshness_watchdog(integer) IS
  'Falha (RAISE) quando alguma esteira de imagem (asia, xbz, catalogo) tem trabalho esperando e nenhuma imagem nova ha mais de p_days dias. Rodada pelo cron image-freshness-watchdog; a falha aparece em v_system_alerts (CRON_FAIL_RECENT).';

DO $perm$
BEGIN
  REVOKE ALL ON FUNCTION public.fn_image_pipeline_freshness(integer) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.fn_image_freshness_watchdog(integer) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_image_pipeline_freshness(integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_image_freshness_watchdog(integer) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.fn_image_freshness_watchdog(integer) FROM authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_image_pipeline_freshness(integer) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_image_pipeline_freshness(integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_image_freshness_watchdog(integer) TO service_role;
  END IF;
  GRANT EXECUTE ON FUNCTION public.fn_image_pipeline_freshness(integer) TO postgres;
  GRANT EXECUTE ON FUNCTION public.fn_image_freshness_watchdog(integer) TO postgres;
END $perm$;

-- 7. Crons ----------------------------------------------------------------------------------------
DO $sched$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('xbz-image-cycle', 'image-freshness-watchdog');

  -- Mesma janela do asia-image-uploader (01-08h UTC), a cada 15 min; 50 itens por ciclo.
  PERFORM cron.schedule(
    'xbz-image-cycle',
    '*/15 1-8 * * *',
    $cmd$SELECT public.fn_cron_safe_run(78::bigint, 'SELECT public.fn_xbz_run_image_cycle(50, 0);', 120000, 'xbz-img-cycle');$cmd$
  );

  -- A cada 15 min: a view v_system_alerts só acusa CRON_FAIL_RECENT com 3+ falhas na última hora (ou falha depois de
  -- um sucesso); um job horário que nunca teve sucesso não apareceria. Falha enquanto houver esteira parada e
  -- volta a passar sozinho quando entrar imagem.
  PERFORM cron.schedule(
    'image-freshness-watchdog',
    '*/15 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(79::bigint, 'SELECT public.fn_image_freshness_watchdog(3);', 30000, 'img-freshness');$cmd$
  );
END $sched$;
