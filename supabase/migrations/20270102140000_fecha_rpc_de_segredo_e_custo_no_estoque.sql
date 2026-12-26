-- Migration: 20270102140000_fecha_rpc_de_segredo_e_custo_no_estoque
-- Rollback: supabase/rollbacks/20270102140000_rollback.sql
--
-- Restringe EXECUTE de rotinas internas a service_role/dono e devolve o SELECT por coluna em stock_snapshots e
-- stock_daily_summary (mesmas listas da 20261207012000), conforme AGENTS.md, "Informacao restrita".
-- Nao muda dados nem o corpo das funcoes.

DO $mig$
DECLARE
  v_fn text;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.fn_get_asia_api_key()',
    'public.fn_get_asia_secret_key()',
    'public.fn_get_cf_api_token()',
    'public.fn_get_cf_credentials()',
    'public.fn_get_cf_account_id()',
    'public.fn_get_sm_session_cookie()',
    'public.fn_get_spot_access_key()',
    'public.get_edge_function_secret(text)',
    'public.cron_invoke_edge(text,jsonb,integer)',
    'public.fn_bronze_mark_absent(text,uuid)',
    'public.fn_xbz_site_enqueue(integer,integer,text)',
    'public.fn_asia_ingest_all_pages(integer)',
    'public.fn_cf_collect_sm_legacy_dispatch(integer,integer)'
  ]
  LOOP
    IF to_regprocedure(v_fn) IS NULL THEN
      RAISE NOTICE 'funcao % nao existe - ignorada', v_fn;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    IF has_function_privilege('authenticated', v_fn, 'EXECUTE') OR has_function_privilege('anon', v_fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'pos-check: % ainda executavel por anon/authenticated', v_fn;
    END IF;
  END LOOP;

  IF to_regclass('public.stock_snapshots') IS NOT NULL THEN
    REVOKE SELECT ON TABLE public.stock_snapshots FROM authenticated;
    GRANT SELECT (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id, stock_main_old, stock_main_new, stock_main_delta, stock_other_old, stock_other_new, stock_other_delta, stock_total_old, stock_total_new, change_type, captured_at, sync_source) ON TABLE public.stock_snapshots TO authenticated;
    IF has_table_privilege('authenticated', 'public.stock_snapshots', 'SELECT')
       OR has_column_privilege('authenticated', 'public.stock_snapshots', 'cost_price_new', 'SELECT') THEN
      RAISE EXCEPTION 'pos-check: custo de stock_snapshots ainda legivel';
    END IF;
  END IF;

  IF to_regclass('public.stock_daily_summary') IS NOT NULL THEN
    REVOKE SELECT ON TABLE public.stock_daily_summary FROM authenticated;
    GRANT SELECT (id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, product_id, summary_date, stock_open, stock_close, stock_min, stock_max, net_change, units_depleted, units_restocked, restock_detected, restock_quantity, restock_count, sync_count, created_at, restock_zero_to_positive) ON TABLE public.stock_daily_summary TO authenticated;
    IF has_table_privilege('authenticated', 'public.stock_daily_summary', 'SELECT')
       OR has_column_privilege('authenticated', 'public.stock_daily_summary', 'cost_price_close', 'SELECT') THEN
      RAISE EXCEPTION 'pos-check: custo de stock_daily_summary ainda legivel';
    END IF;
  END IF;
END
$mig$;
