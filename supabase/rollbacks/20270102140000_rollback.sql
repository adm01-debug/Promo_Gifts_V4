-- Rollback de 20270102140000_fecha_rpc_de_segredo_e_custo_no_estoque.sql
-- Volta aos privilegios anteriores. Use so se um fluxo legitimo parar.
DO $rb$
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
    IF to_regprocedure(v_fn) IS NOT NULL THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn);
    END IF;
  END LOOP;

  IF to_regclass('public.stock_snapshots') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.stock_snapshots TO authenticated;
  END IF;
  IF to_regclass('public.stock_daily_summary') IS NOT NULL THEN
    GRANT SELECT ON TABLE public.stock_daily_summary TO authenticated;
  END IF;
END
$rb$;
