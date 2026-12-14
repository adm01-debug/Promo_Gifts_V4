CREATE OR REPLACE FUNCTION public.fn_purge_old_stock_snapshots(p_retention_days integer DEFAULT 60, p_batch integer DEFAULT 500000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- ARQUIVA, NUNCA APAGA (regra do dono, 08/12/2026): as linhas com mais de p_retention_days dias
-- (piso de 31) são MOVIDAS para public.stock_snapshots_archive, no mesmo comando que as remove da origem.
DECLARE
  v_cutoff     timestamptz := now() - make_interval(days => GREATEST(p_retention_days, 31));
  v_max        integer := GREATEST(p_batch, 1);
  v_lote       constant integer := 10000;                          -- linhas por comando
  v_prazo      timestamptz := clock_timestamp() + interval '40 seconds';  -- o cron mata em 55 s
  v_arquivados integer := 0;
  v_parcial    boolean := false;
  v_lidas      integer;
  v_copiadas   integer;
  v_removidas  integer;
BEGIN
  -- fix_version: purge_stock_snapshots_arquiva_v1
  -- lock transacional: se outra execucao roda, sai sem erro
  IF NOT pg_try_advisory_xact_lock(91010060) THEN
    RETURN jsonb_build_object('status','skipped_locked','ts',now());
  END IF;

  -- piso de seguranca: nunca move abaixo de 31 dias (protege o lookback de 30d do forecast)
  LOOP
    EXIT WHEN v_arquivados >= v_max;
    IF clock_timestamp() >= v_prazo THEN
      v_parcial := true;
      EXIT;
    END IF;

    WITH lote AS (
      SELECT s.id, s.variant_supplier_source_id, s.supplier_id, s.supplier_branch_id,
             s.variant_id, s.product_id,
             s.stock_main_old, s.stock_main_new, s.stock_main_delta,
             s.stock_other_old, s.stock_other_new, s.stock_other_delta,
             s.stock_total_old, s.stock_total_new,
             s.cost_price_old, s.cost_price_new, s.cost_price_delta,
             s.change_type, s.captured_at, s.sync_source
        FROM public.stock_snapshots s
       WHERE s.captured_at < v_cutoff
       ORDER BY s.captured_at, s.id
       LIMIT LEAST(v_lote, v_max - v_arquivados)
         FOR UPDATE SKIP LOCKED
    ), copiadas AS (
      INSERT INTO public.stock_snapshots_archive
             (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
              stock_main_old, stock_main_new, stock_main_delta,
              stock_other_old, stock_other_new, stock_other_delta,
              stock_total_old, stock_total_new,
              cost_price_old, cost_price_new, cost_price_delta,
              change_type, captured_at, sync_source, archived_at)
      SELECT id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id,
             stock_main_old, stock_main_new, stock_main_delta,
             stock_other_old, stock_other_new, stock_other_delta,
             stock_total_old, stock_total_new,
             cost_price_old, cost_price_new, cost_price_delta,
             change_type, captured_at, sync_source, now()
        FROM lote
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    ), removidas AS (
      DELETE FROM public.stock_snapshots s
       USING lote l
       WHERE s.id = l.id
         AND (EXISTS (SELECT 1 FROM copiadas c WHERE c.id = l.id)
              OR EXISTS (SELECT 1 FROM public.stock_snapshots_archive a
                          WHERE a.id = l.id
                            AND (a.variant_supplier_source_id, a.supplier_id, a.supplier_branch_id,
                                 a.variant_id, a.product_id, a.stock_main_old, a.stock_main_new,
                                 a.stock_other_old, a.stock_other_new, a.cost_price_old,
                                 a.cost_price_new, a.change_type, a.captured_at, a.sync_source)
                                IS NOT DISTINCT FROM
                                (l.variant_supplier_source_id, l.supplier_id, l.supplier_branch_id,
                                 l.variant_id, l.product_id, l.stock_main_old, l.stock_main_new,
                                 l.stock_other_old, l.stock_other_new, l.cost_price_old,
                                 l.cost_price_new, l.change_type, l.captured_at, l.sync_source)))
      RETURNING s.id
    )
    SELECT (SELECT count(*) FROM lote),
           (SELECT count(*) FROM copiadas),
           (SELECT count(*) FROM removidas)
      INTO v_lidas, v_copiadas, v_removidas;

    EXIT WHEN v_lidas = 0;

    -- conferência: tudo que foi lido saiu da origem, e só saiu se está no arquivo
    IF v_removidas <> v_lidas OR v_copiadas > v_removidas THEN
      RAISE EXCEPTION 'fn_purge_old_stock_snapshots: conferencia falhou (lidas=%, copiadas=%, removidas=%); nada foi movido',
        v_lidas, v_copiadas, v_removidas
        USING ERRCODE = 'XX001';
    END IF;

    v_arquivados := v_arquivados + v_removidas;
  END LOOP;

  RETURN jsonb_build_object(
    'status','ok',
    'cutoff', v_cutoff,
    'retention_days_efetivo', GREATEST(p_retention_days, 31),
    'batch', v_max,
    'arquivados', v_arquivados,
    'deletados', v_arquivados,   -- chave antiga, mesmo valor (compatibilidade)
    'parcial', v_parcial,
    'ts', now()
  );
END
$function$
