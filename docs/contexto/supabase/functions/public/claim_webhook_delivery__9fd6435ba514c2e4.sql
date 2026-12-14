CREATE OR REPLACE FUNCTION public.claim_webhook_delivery(p_webhook_id uuid, p_payload_hash text, p_dedup_window_seconds integer DEFAULT 300)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_recent_count INT;
  v_rows_inserted INT;
BEGIN
  IF p_payload_hash IS NULL THEN
    RETURN TRUE; -- no hash → no dedup, always allow
  END IF;

  -- Expire stale locks (handles edge-function crashes before release was called).
  DELETE FROM public.webhook_delivery_locks
  WHERE webhook_id    = p_webhook_id
    AND payload_hash  = p_payload_hash
    AND claimed_at    < NOW() - INTERVAL '15 minutes';

  -- Check for a recent successful delivery within the dedup window.
  SELECT COUNT(*)
    INTO v_recent_count
    FROM public.webhook_deliveries
   WHERE webhook_id   = p_webhook_id
     AND payload_hash = p_payload_hash
     AND status_code  BETWEEN 200 AND 299
     AND attempted_at > NOW() - (p_dedup_window_seconds || ' seconds')::INTERVAL;

  IF v_recent_count > 0 THEN
    RETURN FALSE; -- duplicate: recent successful delivery exists
  END IF;

  -- Atomically acquire the delivery lock.
  -- ON CONFLICT DO NOTHING means a concurrent claim for the same key yields 0
  -- inserted rows (ROW_COUNT = 0) without error — the caller skips delivery.
  INSERT INTO public.webhook_delivery_locks (webhook_id, payload_hash)
  VALUES (p_webhook_id, p_payload_hash)
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_rows_inserted = ROW_COUNT;
  RETURN v_rows_inserted > 0; -- TRUE = lock acquired; FALSE = already claimed
END;
$function$
