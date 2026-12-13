-- Item 192 do catalogo de auditoria (anexo A): webhooks automaticos de
-- orcamento nunca disparam.
--
-- A trigger function `public.dispatch_quote_webhook_event()` existe em
-- producao e enfileira em `public.webhook_outbox` (assincrono, com EXCEPTION
-- WHEN OTHERS para nao bloquear a transacao). Ela so estava ligada em
-- `public.kit_share_tokens` (migration 20260522114122), nunca em `quotes`.
-- Sem esta trigger, `quote.created` / `quote.<status>` nunca chegam a outbox
-- e o dispatcher nao tem nada para entregar.
--
-- Eventos cobertos pela funcao: INSERT -> 'quote.created';
-- UPDATE com mudanca de status -> 'quote.' || new.status (sem mudanca = no-op).

DROP TRIGGER IF EXISTS trg_dispatch_quote_webhook_event ON public.quotes;

CREATE TRIGGER trg_dispatch_quote_webhook_event
  AFTER INSERT OR UPDATE OF status ON public.quotes
  FOR EACH ROW
  EXECUTE FUNCTION public.dispatch_quote_webhook_event();

COMMENT ON TRIGGER trg_dispatch_quote_webhook_event ON public.quotes IS
  'Enfileira quote.created/quote.<status> em webhook_outbox (item 192 da auditoria).';
