-- =============================================================================
-- Cron 252 `expire-stale-password-reset-requests` falha todo dia desde que o
-- fn_cron_safe_run passou a propagar erro (20261130015015):
--   ERROR: new row for relation "password_reset_requests" violates check
--   constraint "password_reset_requests_status_check"
-- (cron.job_run_details, 2026-12-09, 10 e 11 06:07 UTC — retrato da branch contexto).
--
-- CAUSA: public.expire_stale_password_reset_requests() grava status = 'expired',
-- mas o CHECK só aceita {pending, approved, rejected} (lote_a_03) e o front
-- (src/lib/password-reset-status-config.ts) usa a mesma máquina de 3 estados.
-- Efeito: pedido pendente há mais de 7 dias nunca expira e, pelo índice único
-- password_reset_requests_one_pending_per_email, trava novo pedido do mesmo e-mail.
--
-- CORREÇÃO: expirar = rejeitar automaticamente (estado terminal já existente),
-- mantendo a anotação '[auto-expired after 7 days pending]'. Sem mudar o CHECK,
-- sem mudar o front. Mesma assinatura, mesmo SECURITY DEFINER/search_path.
--
-- Rollback: supabase/rollbacks/20261223120000_rollback.sql
-- =============================================================================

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
     SET status = 'rejected',
         reviewed_at = now(),
         reviewer_notes = COALESCE(reviewer_notes, '') ||
           '[auto-expired after 7 days pending]'
   WHERE status = 'pending'
     AND requested_at < now() - INTERVAL '7 days';
  GET DIAGNOSTICS expired_count = ROW_COUNT;
  RETURN expired_count;
END;
$function$;
