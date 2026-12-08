-- Rollback: 20261209100000_imagens_fila_quarentena_cron_xbz_alerta
-- Desliga os 2 crons novos, remove as 2 funções de alarme (sem dado), devolve as 4 funções ao texto de
-- produção anterior (md5 conferido) e volta os CHECKs de status ao que eram. Linhas em `quarantine` NÃO
-- são apagadas: as 9 da Asia que a migration moveu voltam a `uploading` com `last_error` vazio; qualquer
-- outra em `quarantine` vira `error` (status aceito pelo CHECK antigo), mantendo o motivo gravado.

DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('xbz-image-cycle', 'image-freshness-watchdog');
END $rb$;

DROP FUNCTION IF EXISTS public.fn_image_freshness_watchdog(integer);
DROP FUNCTION IF EXISTS public.fn_image_pipeline_freshness(integer);

UPDATE public.asia_image_import_queue SET status = 'uploading', last_error = NULL
 WHERE status = 'quarantine' AND last_error LIKE 'quarentena (migration 20261209100000)%';
UPDATE public.asia_image_import_queue SET status = 'error' WHERE status = 'quarantine';
UPDATE public.xbz_gallery_staging SET status = 'error' WHERE status = 'quarantine';

ALTER TABLE public.asia_image_import_queue DROP CONSTRAINT IF EXISTS asia_image_import_queue_status_check;
ALTER TABLE public.asia_image_import_queue ADD CONSTRAINT asia_image_import_queue_status_check
  CHECK (status = ANY (ARRAY['pending'::text, 'uploading'::text, 'done'::text, 'error'::text, 'skipped'::text]));
ALTER TABLE public.xbz_gallery_staging DROP CONSTRAINT IF EXISTS chk_status;
ALTER TABLE public.xbz_gallery_staging ADD CONSTRAINT chk_status
  CHECK (status = ANY (ARRAY['pending'::text, 'uploading'::text, 'uploaded'::text, 'promoted'::text, 'error'::text, 'skipped'::text]));

CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  -- Reset uploading → pending (stuck > 5 min)
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'uploading' AND updated_at < NOW() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Retry errors transientes (≤ 2 tentativas)
  UPDATE asia_image_import_queue
  SET status = 'pending', updated_at = NOW()
  WHERE status = 'error' AND attempts <= 2;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  -- Stale mappings
  UPDATE asia_upload_mapping SET status = 'stale'
  WHERE status = 'pending' AND created_at < NOW() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object(
    'queue_recovered', v_recovered, 'errors_retried', v_retried,
    'mapping_stale', v_mapping_stale
  );
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
DECLARE
  v_lock    boolean;
  v_dispatch jsonb;
  v_harvest  jsonb;
  v_stale    jsonb;
BEGIN
  v_lock := pg_try_advisory_lock(74108913);
  IF NOT v_lock THEN
    RETURN jsonb_build_object(
      'status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  END IF;

  BEGIN
    v_stale   := fn_asia_recover_stale_queue();
    PERFORM fn_asia_harvest_queue_batch();

    IF (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending') = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'no_pending', 'stale', v_stale);
    END IF;

    v_dispatch := fn_asia_dispatch_queue_batch(p_limit);

    IF (v_dispatch->>'dispatched')::int = 0 THEN
      PERFORM pg_advisory_unlock(74108913);
      RETURN jsonb_build_object('status', 'dispatch_empty', 'stale', v_stale);
    END IF;

    PERFORM pg_sleep(p_wait_seconds);
    v_harvest := fn_asia_harvest_queue_batch();

    PERFORM pg_advisory_unlock(74108913);

    RETURN jsonb_build_object(
      'status',        'ok',
      'dispatched',    v_dispatch->>'dispatched',
      'harvest',       v_harvest,
      'stale',         v_stale,
      'pending_queue', (SELECT COUNT(*) FROM asia_image_import_queue WHERE status = 'pending')
    );
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_unlock(74108913);
    RAISE;
  END;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.fn_xbz_recover_stale()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
    UPDATE public.xbz_gallery_staging
       SET status='pending', updated_at=now()
    WHERE status='uploading' AND updated_at < now()-INTERVAL '5 minutes';
    GET DIAGNOSTICS v_recovered=ROW_COUNT;

    UPDATE public.xbz_gallery_staging
       SET status='pending', error_message=NULL, updated_at=now()
    WHERE status='error'
      AND coalesce(retry_count,0)<3
      AND error_message NOT ILIKE '%404%'
      AND error_message NOT ILIKE '%not found%'
      AND error_message NOT ILIKE '%permanent%';
    GET DIAGNOSTICS v_retried=ROW_COUNT;

    UPDATE public.xbz_upload_mapping SET status='stale'
    WHERE status='pending' AND created_at < now()-INTERVAL '5 minutes';
    GET DIAGNOSTICS v_mapping_stale=ROW_COUNT;

    RETURN jsonb_build_object(
        'staging_recovered',v_recovered,'errors_retried',v_retried,'mapping_stale',v_mapping_stale
    );
END $function$
;
CREATE OR REPLACE FUNCTION public.fn_xbz_run_image_cycle(p_limit integer DEFAULT 50, p_wait_seconds integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'net'
AS $function$
DECLARE
    v_lock_acquired boolean; v_dispatch jsonb; v_harvest jsonb;
    v_stale jsonb; v_pending_count bigint;
BEGIN
    v_lock_acquired:=pg_try_advisory_lock(74108912);
    IF NOT v_lock_acquired THEN
        RETURN jsonb_build_object(
            'status','skipped_already_running',
            'pending_staging',(SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status='pending')
        );
    END IF;
    BEGIN
        v_stale  := public.fn_xbz_recover_stale();
        PERFORM    public.fn_xbz_harvest_image_batch();
        SELECT COUNT(*) INTO v_pending_count FROM public.xbz_gallery_staging WHERE status='pending';
        IF v_pending_count=0 THEN
            PERFORM pg_advisory_unlock(74108912);
            RETURN jsonb_build_object('status','no_pending','stale_result',v_stale);
        END IF;
        v_dispatch := public.fn_xbz_dispatch_image_batch(p_limit);
        IF (v_dispatch->>'dispatched')::int=0 THEN
            PERFORM pg_advisory_unlock(74108912);
            RETURN jsonb_build_object('status','dispatch_empty','stale_result',v_stale);
        END IF;
        PERFORM pg_sleep(p_wait_seconds);
        v_harvest := public.fn_xbz_harvest_image_batch();
        PERFORM pg_advisory_unlock(74108912);
        RETURN jsonb_build_object(
            'status','ok',
            'dispatched',   v_dispatch->>'dispatched',
            'harvest',      v_harvest,
            'stale_result', v_stale,
            'pending_staging', (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status='pending'),
            'uploading',       (SELECT COUNT(*) FROM public.xbz_gallery_staging WHERE status='uploading')
        );
    EXCEPTION WHEN OTHERS THEN
        PERFORM pg_advisory_unlock(74108912);
        RAISE;
    END;
END $function$
;
