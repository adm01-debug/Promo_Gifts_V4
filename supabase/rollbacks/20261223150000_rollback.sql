-- Rollback de 20261223150000_webhooks_quote_order_discount.sql
-- Volta a funcao para a versao que estava em producao (so quotes, outbox) e
-- remove as triggers de pedido e desconto.
DROP TRIGGER IF EXISTS trg_dispatch_discount_webhook_event ON public.discount_approval_requests;
DROP TRIGGER IF EXISTS trg_dispatch_order_webhook_event ON public.orders;
DROP TRIGGER IF EXISTS trg_dispatch_quote_webhook_event ON public.quotes;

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
  IF TG_OP = 'INSERT' THEN
    _event := 'quote.created';
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      _event := 'quote.' || NEW.status;
    ELSE
      RETURN NEW;
    END IF;
  ELSE
    RETURN NEW;
  END IF;

  _payload := jsonb_build_object(
    'quote_id',     NEW.id,
    'quote_number', NEW.quote_number,
    'status',       NEW.status,
    'old_status',   OLD.status,
    'seller_id',    NEW.seller_id,
    'client_id',    NEW.client_id,
    'client_name',  NEW.client_name,
    'client_company', NEW.client_company,
    'subtotal',     NEW.subtotal,
    'total',        NEW.total,
    'discount_percent', NEW.discount_percent,
    'valid_until',  NEW.valid_until,
    'event_at',     now()
  );

  INSERT INTO public.webhook_outbox (event, payload, next_attempt_at)
  VALUES (_event, _payload, now());

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;