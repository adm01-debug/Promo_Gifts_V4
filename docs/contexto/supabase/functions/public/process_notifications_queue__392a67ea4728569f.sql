CREATE OR REPLACE FUNCTION public.process_notifications_queue(p_limit integer DEFAULT 500)
 RETURNS TABLE(id uuid, user_id uuid, title text, message text, type text, category text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
BEGIN
  -- Atomically claim notifications that are:
  --   a) not yet confirmed delivered (dispatched_at IS NULL), AND
  --   b) either never claimed or whose claim lease has expired.
  -- Sets a 15-minute lease; does NOT set dispatched_at.
  -- dispatched_at is set only by confirm_notifications_dispatched() after delivery.
  RETURN QUERY
    WITH claimed AS (
      SELECT wn.id
      FROM public.workspace_notifications wn
      WHERE wn.dispatched_at IS NULL
        AND (
          wn.dispatch_claim_expires_at IS NULL
          OR wn.dispatch_claim_expires_at < NOW()
        )
      ORDER BY wn.created_at ASC
      LIMIT p_limit
      FOR UPDATE SKIP LOCKED
    )
    UPDATE public.workspace_notifications wn
    SET dispatch_claim_expires_at = NOW() + INTERVAL '15 minutes'
    FROM claimed
    WHERE wn.id = claimed.id
    RETURNING wn.id, wn.user_id, wn.title, wn.message, wn.type, wn.category, wn.created_at;

END;
$function$
