-- Migration: 20261211000000_restaura_fn_resolve_supplier_arrivals
-- Rollback: supabase/rollbacks/20261211000000_rollback.sql
--
-- Problema (lido na produção em 13/12/2026, só leitura):
--   desde 12/12/2026 14:44:56 UTC nenhuma linha entra em public.stock_snapshots, de nenhum fornecedor
--   (ASIA, XBZ, SOMARCAS, STRICKER). O gatilho trg_resolve_supplier_arrivals (AFTER INSERT) chama
--   public.fn_resolve_supplier_arrivals(), que na produção voltou ao corpo de junho: lê NEW.source_id e
--   NEW.snapshot_date, colunas que stock_snapshots não tem. Todo INSERT falha com
--   'record "new" has no field "source_id"', e o import da SPOT (fn_spot_stock_fast_sync) aborta
--   em todas as rodadas de 13/12 (spot_stock_collect_log, phase = 'import').
--
-- Correção: devolve o corpo que a função tinha no baseline de 10/12/2026
--   (supabase/baseline/20261210160000_baseline_schema.sql), que usa NEW.variant_supplier_source_id e
--   NEW.captured_at e só age quando o estoque sobe. Mesma assinatura, mesmo SECURITY DEFINER e
--   search_path; o gatilho não muda. Nada é apagado.

CREATE OR REPLACE FUNCTION "public"."fn_resolve_supplier_arrivals"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_delta         integer;
  v_snapshot_date date;
BEGIN
  -- [C2] usar deltas pré-calculadas
  v_delta := COALESCE(NEW.stock_main_delta, 0) + COALESCE(NEW.stock_other_delta, 0);
  IF v_delta <= 0 THEN RETURN NULL; END IF;

  v_snapshot_date := NEW.captured_at::date;

  -- Idempotência: snapshot já resolveu uma promessa?
  IF EXISTS (
    SELECT 1 FROM public.supplier_replenishment_events
    WHERE arrival_snapshot_id = NEW.id
  ) THEN RETURN NULL; END IF;

  -- Casar com promessa pendente mais próxima
  UPDATE public.supplier_replenishment_events
  SET
    resolution          = 'fulfilled',
    actual_date         = v_snapshot_date,
    actual_quantity     = v_delta,
    resolved_at         = now(),
    arrival_snapshot_id = NEW.id,
    updated_at          = now()
  WHERE id = (
    SELECT id
    FROM public.supplier_replenishment_events
    WHERE source_id  = NEW.variant_supplier_source_id
      AND resolution = 'pending'
      AND ABS(promised_date - v_snapshot_date) <= 15
    ORDER BY
      ABS(promised_date - v_snapshot_date) ASC,
      ABS(COALESCE(promised_quantity, 0) - v_delta) ASC
    LIMIT 1
  );

  RETURN NULL;
END;
$$;

ALTER FUNCTION public.fn_resolve_supplier_arrivals() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.fn_resolve_supplier_arrivals() FROM PUBLIC;
GRANT ALL ON FUNCTION public.fn_resolve_supplier_arrivals() TO service_role;
