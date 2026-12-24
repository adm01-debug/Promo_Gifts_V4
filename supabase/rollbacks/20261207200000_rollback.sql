-- Rollback: 20261207200000_notification_queue_lease_state
--
-- ATENCAO: o estado anterior e o bug (process-queue marcava is_read=true em
-- tudo). Reverter devolve o P0 #9. Use so se o lease causar perda de notificacao.

DROP INDEX IF EXISTS public.idx_workspace_notifications_unread;
DROP INDEX IF EXISTS public.idx_workspace_notifications_undispatched;

-- Volta à versao da 20260623201801 (a que causa o bug).
CREATE OR REPLACE FUNCTION public.process_notifications_queue(p_limit integer DEFAULT 100)
RETURNS TABLE(id uuid, user_id uuid, title text, message text, type text, category text, created_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT wn.id, wn.user_id, wn.title, wn.message, wn.type, wn.category, wn.created_at
    FROM public.workspace_notifications wn
   WHERE wn.is_read = false
   ORDER BY wn.created_at ASC
   LIMIT p_limit;
$function$;

DROP FUNCTION IF EXISTS public.confirm_notifications_dispatched(uuid[]);
CREATE OR REPLACE FUNCTION public.confirm_notifications_dispatched(p_ids uuid[])
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  UPDATE public.workspace_notifications
     SET is_read = true
   WHERE id = ANY(p_ids)
     AND is_read = false;
$function$;

ALTER TABLE public.workspace_notifications
  DROP COLUMN IF EXISTS dispatch_claim_expires_at,
  DROP COLUMN IF EXISTS dispatched_at;
