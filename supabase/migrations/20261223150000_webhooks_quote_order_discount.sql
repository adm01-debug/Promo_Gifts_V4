-- Item 193 do catalogo (anexo A linha 11 · parcial · codigo + migration):
-- webhooks automaticos de pedido e de desconto nunca disparam.
--
-- A versao canonica de `public.dispatch_quote_webhook_event()` em producao
-- (20260419130037, reaplicada em 20261223130000) so trata `quotes`: qualquer
-- outra tabela cai no `ELSE RETURN NEW`. Mesmo com uma trigger em `orders` ou
-- `discount_approval_requests`, nenhum evento sairia.
--
-- A versao escrita em 20260514112149 ja continha os tres ramos (quotes, orders,
-- discount_approval_requests) e o filtro por `outbound_webhooks.events`, mas foi
-- sobrescrita. Esta migration reinstala essa funcao, agora gravando em
-- `webhook_outbox` (assincrono, o dispatcher e `webhook-dispatcher`), e liga as
-- tres triggers: a entrega roda fora da transacao do pedido.
--
-- Eventos:
--   orders                     INSERT -> order.created
--                              UPDATE de status -> order.<status>
--   discount_approval_requests INSERT -> discount.requested
--                              UPDATE para approved/rejected -> discount.<status>
--   quotes                     INSERT -> quote.created
--                              UPDATE de status -> quote.<status>
-- Evento sem webhook inscrito em `outbound_webhooks.events` nao gera linha.

CREATE OR REPLACE FUNCTION public.dispatch_quote_webhook_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $function$
DECLARE
  _event text;
  _payload jsonb;
BEGIN
  IF TG_TABLE_NAME = 'quotes' THEN
    IF TG_OP = 'INSERT' THEN
      _event := 'quote.created';
    ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      _event := 'quote.' || NEW.status;
    ELSE
      RETURN NEW;
    END IF;
    _payload := jsonb_build_object(
      'quote_id', NEW.id,
      'quote_number', NEW.quote_number,
      'status', NEW.status,
      'old_status', OLD.status,
      'seller_id', NEW.seller_id,
      'client_id', NEW.client_id,
      'client_name', NEW.client_name,
      'client_company', NEW.client_company,
      'subtotal', NEW.subtotal,
      'total', NEW.total,
      'discount_percent', NEW.discount_percent,
      'valid_until', NEW.valid_until,
      'event_at', now()
    );
  ELSIF TG_TABLE_NAME = 'orders' THEN
    IF TG_OP = 'INSERT' THEN
      _event := 'order.created';
    ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
      _event := 'order.' || NEW.status;
    ELSE
      RETURN NEW;
    END IF;
    _payload := jsonb_build_object(
      'order_id', NEW.id,
      'order_number', NEW.order_number,
      'status', NEW.status,
      'old_status', OLD.status,
      'quote_id', NEW.quote_id,
      'seller_id', NEW.seller_id,
      'client_id', NEW.client_id,
      'client_name', NEW.client_name,
      'client_company', NEW.client_company,
      'subtotal', NEW.subtotal,
      'total', NEW.total,
      'fulfillment_status', NEW.fulfillment_status,
      'event_at', now()
    );
  ELSIF TG_TABLE_NAME = 'discount_approval_requests' THEN
    IF TG_OP = 'INSERT' THEN
      _event := 'discount.requested';
    ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status
          AND NEW.status IN ('approved', 'rejected') THEN
      _event := 'discount.' || NEW.status;
    ELSE
      RETURN NEW;
    END IF;
    _payload := jsonb_build_object(
      'request_id', NEW.id,
      'quote_id', NEW.quote_id,
      'seller_id', NEW.seller_id,
      'admin_id', NEW.admin_id,
      'status', NEW.status,
      'old_status', OLD.status,
      'requested_discount_percent', NEW.requested_discount_percent,
      'max_allowed_percent', NEW.max_allowed_percent,
      'event_at', now()
    );
  ELSE
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.outbound_webhooks
     WHERE active = true AND _event = ANY (events)
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.webhook_outbox (event, payload, next_attempt_at)
  VALUES (_event, _payload, now());

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Falha na outbox nunca bloqueia a transacao do orcamento/pedido.
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.dispatch_quote_webhook_event() IS
  'Enfileira quote.*, order.* e discount.* em webhook_outbox quando ha webhook inscrito (anexo A linha 11).';

DROP TRIGGER IF EXISTS trg_dispatch_quote_webhook_event ON public.quotes;
CREATE TRIGGER trg_dispatch_quote_webhook_event
  AFTER INSERT OR UPDATE OF status ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.dispatch_quote_webhook_event();

DROP TRIGGER IF EXISTS trg_dispatch_order_webhook_event ON public.orders;
CREATE TRIGGER trg_dispatch_order_webhook_event
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.dispatch_quote_webhook_event();

DROP TRIGGER IF EXISTS trg_dispatch_discount_webhook_event ON public.discount_approval_requests;
CREATE TRIGGER trg_dispatch_discount_webhook_event
  AFTER INSERT OR UPDATE OF status ON public.discount_approval_requests
  FOR EACH ROW EXECUTE FUNCTION public.dispatch_quote_webhook_event();