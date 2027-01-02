-- E687: orçamento não é apagado por usuário; é cancelado (soft_delete_quote) e o histórico fica.
-- RLS de public.quotes continua ligada; service_role (rotinas do servidor) não muda.
-- Rollback: supabase/rollbacks/20270106120000_rollback.sql
REVOKE DELETE ON public.quotes FROM PUBLIC, anon, authenticated;
