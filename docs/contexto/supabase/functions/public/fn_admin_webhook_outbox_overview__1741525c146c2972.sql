CREATE OR REPLACE FUNCTION public.fn_admin_webhook_outbox_overview(_status text DEFAULT NULL::text, _limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _counts jsonb;
  _items  jsonb;
  _oldest timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_object_agg(status, n), '{}'::jsonb)
    INTO _counts
    FROM (SELECT status, count(*) AS n FROM public.webhook_outbox GROUP BY status) s;

  SELECT min(created_at) INTO _oldest
    FROM public.webhook_outbox WHERE status = 'pending';

  SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.created_at DESC), '[]'::jsonb)
    INTO _items
    FROM (
      SELECT id, event, status, attempts, max_attempts, error_message,
             next_attempt_at, sent_at, created_at
        FROM public.webhook_outbox
       WHERE (_status IS NULL OR status = _status)
       ORDER BY created_at DESC
       LIMIT GREATEST(1, LEAST(COALESCE(_limit, 50), 200))
    ) i;

  RETURN jsonb_build_object('counts', _counts, 'oldest_pending_at', _oldest, 'items', _items);
END;
$function$
