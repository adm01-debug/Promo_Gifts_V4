-- Migration: 20261202160700_audit_trigger_quote_items
-- Acrescenta a trilha de auditoria DB-level que falta em public.quote_items.
--
-- Causa: 20261005124501_audit_triggers_critical_tables criou trg_audit_<tabela>
-- com public.fn_audit_row_change() em profiles, suppliers, seller_carts,
-- discount_approval_requests, orders e quotes — mas não em quote_items. Hoje a
-- tabela tem 7 triggers (set_updated_at_trigger,
-- trg_prevent_non_admin_quote_item_price_change,
-- trg_quote_items_calc_subtotal, trg_quote_items_discount_integrity_deferred,
-- trg_quote_items_parent_immutable, trg_quotes_recalc_from_items,
-- trg_validate_selected_packaging) e nenhum de auditoria: mudança de
-- unit_price, discount_amount ou subtotal de item de orçamento não deixa
-- registro de autor nem de horário.
--
-- Por que é seguro: reaproveita a função já em produção, sem alterá-la. Ela é
-- SECURITY DEFINER, deriva tabela/ação de TG_TABLE_NAME/TG_OP, ignora UPDATE
-- que só mexe em updated_at/version e tem EXCEPTION WHEN OTHERS que devolve a
-- row — auditoria não derruba a escrita do orçamento. Destino é o mesmo
-- admin_audit_log de trg_audit_quotes, cuja leitura já é restrita por
-- can_view_audit_logs(); nenhum acesso novo é concedido.
--
-- Rollback: supabase/rollbacks/20261202160700_rollback.sql

DROP TRIGGER IF EXISTS trg_audit_quote_items ON public.quote_items;

CREATE TRIGGER trg_audit_quote_items
  AFTER INSERT OR UPDATE OR DELETE ON public.quote_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row_change();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_audit_quote_items'
      AND tgrelid = 'public.quote_items'::regclass
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'trg_audit_quote_items nao criado';
  END IF;
END $$;
