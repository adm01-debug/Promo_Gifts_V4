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
END $function$
