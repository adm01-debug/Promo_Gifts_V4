-- Rollback de 20261222150000: volta ao corpo de 20260623201801.
DROP FUNCTION IF EXISTS public.process_notifications_queue(integer);
CREATE FUNCTION public.process_notifications_queue(p_limit integer DEFAULT 100)
RETURNS TABLE(id uuid, user_id uuid, title text, message text, type text, category text, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT wn.id, wn.user_id, wn.title, wn.message, wn.type, wn.category, wn.created_at
FROM public.workspace_notifications wn WHERE wn.is_read = false ORDER BY wn.created_at ASC LIMIT p_limit; $$;
DROP FUNCTION IF EXISTS public.confirm_notifications_dispatched(uuid[]);
CREATE FUNCTION public.confirm_notifications_dispatched(p_ids uuid[])
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ UPDATE public.workspace_notifications SET is_read = true WHERE id = ANY(p_ids) AND is_read = false; $$;
