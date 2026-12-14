CREATE OR REPLACE FUNCTION public.fn_admin_webhook_outbox_requeue(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_above(auth.uid()) THEN
    RAISE EXCEPTION 'insufficient_privilege: requer admin' USING ERRCODE = '42501';
  END IF;

  UPDATE public.webhook_outbox
     SET status = 'pending',
         attempts = 0,
         next_attempt_at = now(),
         error_message = NULL,
         updated_at = now()
   WHERE id = _id
     AND status IN ('dead_letter', 'failed');
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n > 0;
END;
$function$
