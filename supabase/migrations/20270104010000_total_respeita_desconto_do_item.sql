-- Etapa 111 (ACH-093): o total do orcamento passa a respeitar o desconto por item.
--
-- Rollback: supabase/rollbacks/20270104010000_rollback.sql
--
-- Hoje existem duas contas com entendimentos diferentes: fn_quote_items_calc_subtotal (trigger do item)
-- subtrai quote_items.discount_amount do subtotal da linha, mas fn_quotes_recalc_subtotal_from_items
-- (trigger do orcamento) somava apenas quantity * unit_price + personalization_cost. Resultado: um item
-- com desconto aparece na tela com o desconto na linha e NAO abate do total. E latente porque a tela do
-- Gifts grava 0, mas fura por CRM, SQL ou integracao. Decisao do dono: alinhar as duas contas, nunca
-- proibir o desconto por item (o CRM escreve nessas tabelas).
--
-- Mesma regra de fn_quote_items_calc_subtotal, para nao existir terceira versao:
--   quantity * unit_price + personalization_cost - COALESCE(discount_amount, 0)
-- Nao muda nenhuma outra linha do orcamento (markup, desconto do orcamento e frete seguem iguais).
-- Reaplicavel.

CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_subtotal_from_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _quote_id uuid;
  _quote_status text;
  _markup numeric;
  _disc_amount_db numeric;
  _disc_pct numeric;
  _ship_type text;
  _ship_cost numeric;
  _real_subtotal numeric(12,2);
  _new_subtotal numeric(12,2);
  _ship_value numeric(12,2);
  _disc_value numeric(12,2);
  _new_total numeric(12,2);
BEGIN
  _quote_id := COALESCE(NEW.quote_id, OLD.quote_id);
  IF _quote_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  SELECT
    status,
    LEAST(50, GREATEST(0, COALESCE(negotiation_markup_percent, 0))),
    COALESCE(discount_amount, 0),
    COALESCE(discount_percent, 0),
    shipping_type,
    COALESCE(shipping_cost, 0)
  INTO _quote_status, _markup, _disc_amount_db, _disc_pct, _ship_type, _ship_cost
  FROM public.quotes WHERE id = _quote_id;

  -- Nao mexer em quotes aprovados/convertidos (imutaveis)
  IF _quote_status IN ('approved', 'converted') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- REAL: soma pura dos itens (sem markup), ja com o desconto da linha (etapa 111)
  SELECT COALESCE(SUM(
           quantity * unit_price
           + COALESCE(personalization_cost, 0)
           - COALESCE(discount_amount, 0)
         ), 0)
  INTO _real_subtotal
  FROM public.quote_items
  WHERE quote_id = _quote_id;
  -- APRESENTADO ao cliente: aplica markup
  _new_subtotal := ROUND(_real_subtotal * (1 + _markup / 100.0), 2);

  -- DESCONTO: discount_percent tem prioridade (espelha logica do frontend)
  IF _disc_pct > 0 THEN
    _disc_value := ROUND(_new_subtotal * (_disc_pct / 100.0), 2);
  ELSE
    _disc_value := _disc_amount_db;
  END IF;

  -- FRETE: somente 'fob_pre' (pré-negociado com custo) entra no total.
  -- Alinhado ao frontend (calculateQuoteTotals): cif/fob/null não somam.
  _ship_value := CASE WHEN _ship_type = 'fob_pre' THEN _ship_cost ELSE 0 END;

  -- TOTAL final
  _new_total := _new_subtotal - _disc_value + _ship_value;

  -- UPDATE apenas se mudou (evita loop com trigger BEFORE em quotes)
  UPDATE public.quotes
  SET subtotal = _new_subtotal,
      total = _new_total,
      discount_amount = _disc_value,
      updated_at = now()
  WHERE id = _quote_id
    AND (subtotal IS DISTINCT FROM _new_subtotal
      OR total IS DISTINCT FROM _new_total
      OR discount_amount IS DISTINCT FROM _disc_value);

  RETURN COALESCE(NEW, OLD);
END;
$function$;
