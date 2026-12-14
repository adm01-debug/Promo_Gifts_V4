CREATE OR REPLACE FUNCTION public.fn_dev_ops_connection_health(_minutes integer DEFAULT 180)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_minutes integer := GREATEST(LEAST(COALESCE(_minutes, 180), 10080), 5);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'window_minutes', v_minutes,
    'latest_captured_at', (SELECT to_jsonb(max(s.captured_at)) FROM public.db_connection_snapshots s),
    'snapshots', COALESCE((
      SELECT jsonb_agg(to_jsonb(g) ORDER BY g.captured_at DESC)
      FROM (
        SELECT s.captured_at, s.total_conns, s.active_conns, s.idle_in_tx_conns,
               s.max_conns, s.usage_pct, s.top_users, s.alert_sent
        FROM public.db_connection_snapshots s
        WHERE s.captured_at >= now() - make_interval(mins => v_minutes)
        ORDER BY s.captured_at DESC
        LIMIT 500
      ) g
    ), '[]'::jsonb)
  );
END;
$function$
