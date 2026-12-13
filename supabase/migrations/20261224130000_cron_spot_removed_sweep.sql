-- Item "P1 / estoque" do catalogo de auditoria (anexo A):
-- "Produtos descontinuados na SPOT continuam ativos no catalogo."
--
-- A varredura existe e ja tem trava de seguranca
-- (`public.fn_admin_spot_removed_sweep(p_dry_run, p_window_hours)` ->
-- `public.fn_mark_removed_from_spot(...)`), mas so roda quando um admin abre
-- `AdminDescontinuadosPage` e clica em simular/aplicar. Medido em 2026-12-13:
-- 3.665 SKUs ativos na SPOT, 0 marcados como removidos em
-- `variant_supplier_sources.removed_from_api`, e a varredura em dry-run com
-- janela de 72h aponta 197 SKUs fora do catalogo atual com cobertura de 94,6%
-- (limite minimo 80%). Sem agendamento, produto cancelado na SPOT continua no
-- catalogo indefinidamente.
--
-- Esta migration agenda a varredura diaria. As protecoes seguem valendo:
--  * janela de 72h em `last_synced_at`: se a coleta de estoque SPOT parar,
--    nenhum SKU entra na lista e a varredura aborta com `lista_vazia`;
--  * cobertura minima de 80%: se a SPOT devolver catalogo parcial, aborta com
--    `cobertura_insuficiente` e nao marca nada;
--  * toda execucao real fica registrada em `product_sync_logs`
--    (`source = 'spot_removed_sweep'`, status `success` ou `aborted`).
--
-- A funcao agendada nao aceita chamada de anon/authenticated (SECURITY DEFINER
-- com acesso revogado): o fluxo com RBAC continua sendo o do admin.

CREATE OR REPLACE FUNCTION public.fn_spot_removed_sweep_scheduled(
  p_dry_run boolean DEFAULT false,
  p_window_hours integer DEFAULT 72
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_window integer := LEAST(GREATEST(COALESCE(p_window_hours, 72), 6), 720);
  v_supplier_id uuid;
  v_skus text[];
  v_last_sync timestamptz;
  v_result jsonb;
BEGIN
  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RETURN jsonb_build_object(
      'aborted', true, 'reason', 'fornecedor_nao_encontrado',
      'dry_run', COALESCE(p_dry_run, false), 'window_hours', v_window
    );
  END IF;

  SELECT max(last_synced_at) INTO v_last_sync
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id;

  SELECT array_agg(supplier_sku) INTO v_skus
    FROM public.variant_supplier_sources
   WHERE supplier_id = v_supplier_id
     AND supplier_sku IS NOT NULL
     AND last_synced_at >= now() - make_interval(hours => v_window);

  v_result := public.fn_mark_removed_from_spot(v_skus, COALESCE(p_dry_run, false))
              || jsonb_build_object('window_hours', v_window, 'last_synced_at', v_last_sync);

  RETURN v_result;
END;
$fn$;

COMMENT ON FUNCTION public.fn_spot_removed_sweep_scheduled(boolean, integer) IS
  'Varredura diaria de SKUs descontinuados na SPOT (agendada em spot-removed-sweep). Mantem as travas de janela de 72h e cobertura minima de 80% de fn_mark_removed_from_spot.';

REVOKE ALL ON FUNCTION public.fn_spot_removed_sweep_scheduled(boolean, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_spot_removed_sweep_scheduled(boolean, integer) FROM anon;
REVOKE ALL ON FUNCTION public.fn_spot_removed_sweep_scheduled(boolean, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.fn_spot_removed_sweep_scheduled(boolean, integer) TO service_role;

DO $sched$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE EXCEPTION 'pg_cron ausente: a varredura de descontinuados da SPOT nao pode ser agendada';
  END IF;

  IF to_regprocedure('public.fn_mark_removed_from_spot(text[],boolean,numeric)') IS NULL THEN
    RAISE EXCEPTION 'fn_mark_removed_from_spot(text[],boolean,numeric) ausente: varredura de descontinuados da SPOT nao pode rodar';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE code IN ('STRICKER', 'SPOT')) THEN
    RAISE EXCEPTION 'fornecedor SPOT/STRICKER ausente: varredura de descontinuados da SPOT nao pode rodar';
  END IF;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'spot-removed-sweep';

  PERFORM cron.schedule(
    'spot-removed-sweep',
    '45 4 * * *',
    $cmd$SELECT public.fn_spot_removed_sweep_scheduled(false, 72);$cmd$
  );
END $sched$;
