CREATE OR REPLACE FUNCTION public.fn_check_dead_letters(_window_hours integer DEFAULT 24)
 RETURNS TABLE(unresolved_count bigint, alert text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count  BIGINT;
  v_alert  TEXT;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.crm_callback_events
  WHERE result = 'error'
    AND received_at >= now() - make_interval(hours => _window_hours);

  IF v_count > 0 THEN
    v_alert := format(
      '⚠️  %s callback(s) do CRM com result=error nas últimas %s h — investigar em crm_callback_events.',
      v_count, _window_hours
    );
    -- WARNING é capturado em cron.job_run_details.return_message
    RAISE WARNING '[dead-letters-check] %', v_alert;
  ELSE
    v_alert := '✅ Nenhum callback com result=error na janela.';
    RAISE NOTICE '[dead-letters-check] %', v_alert;
  END IF;

  RETURN QUERY SELECT v_count, v_alert;
END;
$function$
