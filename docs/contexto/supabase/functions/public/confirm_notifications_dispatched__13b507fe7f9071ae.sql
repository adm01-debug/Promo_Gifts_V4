CREATE OR REPLACE FUNCTION public.confirm_notifications_dispatched(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN 0;
  END IF;

  UPDATE public.workspace_notifications
     SET dispatched_at = NOW(),
         dispatch_claim_expires_at = NULL
   WHERE id = ANY(p_ids)
     AND dispatched_at IS NULL
     AND dispatch_claim_expires_at IS NOT NULL
     AND dispatch_claim_expires_at > NOW();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$
