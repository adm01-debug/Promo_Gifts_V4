-- Rollback: 20261211000000_restaura_fn_resolve_supplier_arrivals
-- Devolve o corpo que estava na produção em 13/12/2026 (lido com pg_get_functiondef).
-- ATENÇÃO: esse corpo quebra todo INSERT em public.stock_snapshots; só use para voltar ao estado anterior.

CREATE OR REPLACE FUNCTION public.fn_resolve_supplier_arrivals()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vss    record;
  v_event  record;
BEGIN
  -- Idempotência: mesmo snapshot não resolve 2x
  IF EXISTS (
    SELECT 1 FROM public.supplier_replenishment_events
    WHERE arrival_snapshot_id = NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  -- Buscar a VSS correspondente ao snapshot
  SELECT * INTO v_vss FROM public.variant_supplier_sources
  WHERE id = NEW.source_id;

  IF NOT FOUND THEN RETURN NEW; END IF;

  -- Buscar promessa pending mais próxima (±15 dias)
  SELECT id INTO v_event
  FROM public.supplier_replenishment_events
  WHERE source_id = NEW.source_id
    AND resolution = 'pending'
    AND ABS(promised_date - NEW.snapshot_date) <= 15
  ORDER BY
    ABS(promised_date - NEW.snapshot_date) ASC,
    ABS(COALESCE(promised_quantity, 0) - COALESCE(NEW.quantity, 0)) ASC
  LIMIT 1;

  IF NOT FOUND THEN RETURN NEW; END IF;

  -- Resolver a promessa
  UPDATE public.supplier_replenishment_events
  SET
    resolution          = 'fulfilled',
    actual_date         = NEW.snapshot_date,
    actual_quantity     = NEW.quantity,
    resolved_at         = now(),
    arrival_snapshot_id = NEW.id,
    updated_at          = now()
  WHERE id = v_event.id;

  RETURN NEW;
END;
$function$

;
