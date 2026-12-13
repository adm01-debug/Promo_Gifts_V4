-- Rollback: 20261223120000_expira_reset_senha_status_valido.sql
-- Restaura a definição anterior (grava 'expired', que o CHECK recusa — o cron 252 volta a falhar).
-- Linhas já rejeitadas por esta migration continuam 'rejected' com a nota '[auto-expired after 7 days pending]'.

CREATE OR REPLACE FUNCTION public.expire_stale_password_reset_requests()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  expired_count integer;
BEGIN
  UPDATE public.password_reset_requests
     SET status = 'expired',
         reviewed_at = now(),
         reviewer_notes = COALESCE(reviewer_notes, '') ||
           '[auto-expired after 7 days pending]'
   WHERE status = 'pending'
     AND requested_at < now() - INTERVAL '7 days';
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$function$;
