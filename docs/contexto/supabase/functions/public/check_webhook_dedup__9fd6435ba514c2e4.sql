CREATE OR REPLACE FUNCTION public.check_webhook_dedup(p_webhook_id uuid, p_payload_hash text, p_dedup_window_seconds integer DEFAULT 300)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_recent_count INT;
  v_lock_key BIGINT;
BEGIN
  -- Without a hash we cannot deduplicate; allow delivery
  IF p_payload_hash IS NULL THEN
    RETURN TRUE;
  END IF;

  -- Serialise concurrent checks for the same webhook + payload combination.
  -- hashtextextended returns 64-bit, avoiding the collision contention of hashtext (32-bit).
  v_lock_key := hashtextextended(p_webhook_id::text || ':' || p_payload_hash, 0);
  PERFORM pg_advisory_xact_lock(v_lock_key);

  SELECT COUNT(*)
    INTO v_recent_count
    FROM public.webhook_deliveries
   WHERE webhook_id = p_webhook_id
     AND payload_hash = p_payload_hash
     AND status_code BETWEEN 200 AND 299
     AND attempted_at > NOW() - (p_dedup_window_seconds || ' seconds')::INTERVAL;

  RETURN v_recent_count = 0; -- TRUE = pode entregar; FALSE = duplicata detectada
END;
$function$
