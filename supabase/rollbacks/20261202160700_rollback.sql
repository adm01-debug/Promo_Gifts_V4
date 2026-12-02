-- Rollback de 20261202160700_audit_trigger_quote_items
-- Remove a trigger de auditoria de quote_items e devolve a tabela aos 7
-- triggers anteriores. public.fn_audit_row_change() continua intacta (é usada
-- por profiles, suppliers, seller_carts, discount_approval_requests, orders e
-- quotes). Linhas já gravadas em admin_audit_log não são apagadas.
DROP TRIGGER IF EXISTS trg_audit_quote_items ON public.quote_items;
