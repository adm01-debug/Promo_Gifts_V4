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
$function$
