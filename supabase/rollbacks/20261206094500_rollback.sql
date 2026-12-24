-- Rollback: 20261206094500_saude_banco_para_de_mentir
--
-- Restaura o corpo original de fn_system_health_summary, a view original com os
-- 9 checks antigos e o grant de EXECUTE para anon, e remove a RPC nova.
-- Nenhum dado e apagado. Atencao: voltar atras devolve o estado em que
-- fn_system_health_summary aborta com 42P01 em toda chamada (tabela
-- _bkp_kit_dims_20260619 nao existe) e em que anon pode executa-la.

DROP FUNCTION IF EXISTS public.fn_system_health_overview();

CREATE OR REPLACE FUNCTION public.fn_system_health_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_result          jsonb;
  v_rls_gap         int;
  v_variants_active bigint;
  v_variants_restock bigint;
  v_products_total  bigint;
  v_products_ai_done bigint;
  v_sales_products  bigint;
  v_sales_revenue   numeric;
  v_fav_lists       bigint;
  v_smoke_pass      int := 0;
  v_smoke_fail      int := 0;
  v_smoke_total     int;
BEGIN
  -- Check 1: Tabelas críticas existem
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('products','product_variants','product_images','orders'))
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  -- Check 2 (BUG-HSC-1 FIX): Colunas next_entry_date/next_entry_quantity EXISTEM em product_variants.
  -- Antes verificava is_generated='ALWAYS', mas são preenchidas por trigger (arquitetura deliberada).
  IF (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema='public' AND table_name='product_variants'
    AND column_name IN ('next_entry_date','next_entry_quantity')) = 2
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  -- Check 3: RPCs novas existem
  IF (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN
    ('get_promo_sales_90d_by_product','get_favorite_list_counts')) = 2
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  -- Check 4: RLS cobertura 100%
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind='r' AND n.nspname='public' AND c.relrowsecurity=false)
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  -- Check 5: Índice parcial existe
  IF EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public'
    AND tablename='product_variants' AND indexname='idx_pv_next_entry_date_nonnull')
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  -- Check 6: Backup tables protegidas (REVOKE aplicado)
  IF NOT has_table_privilege('anon','public._bkp_kit_dims_20260619','SELECT')
    AND NOT has_table_privilege('authenticated','public._bkp_kit_dims_20260619','SELECT')
  THEN v_smoke_pass := v_smoke_pass + 1; ELSE v_smoke_fail := v_smoke_fail + 1; END IF;

  v_smoke_total := v_smoke_pass + v_smoke_fail;

  -- RLS gap
  SELECT COUNT(*) INTO v_rls_gap
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE c.relkind='r' AND n.nspname='public' AND c.relrowsecurity=false;

  -- Variants
  SELECT
    COUNT(*) FILTER (WHERE is_active=true),
    COUNT(*) FILTER (WHERE is_active=true AND next_entry_date IS NOT NULL AND next_entry_date > CURRENT_DATE)
  INTO v_variants_active, v_variants_restock
  FROM product_variants;

  -- Products
  SELECT
    COUNT(*) FILTER (WHERE is_active=true),
    COUNT(*) FILTER (WHERE is_active=true AND ai_title IS NOT NULL)
  INTO v_products_total, v_products_ai_done
  FROM products;

  -- Sales 90d
  SELECT
    COUNT(DISTINCT oi.product_id)::bigint,
    COALESCE(SUM(oi.subtotal),0)
  INTO v_sales_products, v_sales_revenue
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  WHERE o.created_at >= NOW() - INTERVAL '90 days'
    AND o.status NOT IN ('cancelled','refunded','cancelado','estornado')
    AND oi.product_id IS NOT NULL;

  -- Favorite lists
  SELECT COUNT(*) INTO v_fav_lists FROM favorite_lists WHERE is_archived=false;

  v_result := jsonb_build_object(
    'generated_at',       NOW(),
    'health_checks',      jsonb_build_object(
      'pass',             v_smoke_pass,
      'fail',             v_smoke_fail,
      'total',            v_smoke_total,
      'healthy',          v_smoke_fail = 0,
      'note',             'Checks internos diretos (sem fn_run_smoke_tests). Para smoke completo: SELECT * FROM fn_run_smoke_tests()'
    ),
    'rls_coverage',       jsonb_build_object(
      'tables_without_rls', v_rls_gap,
      'healthy',            v_rls_gap = 0
    ),
    'product_variants',   jsonb_build_object(
      'active',              v_variants_active,
      'with_restock_date',   v_variants_restock,
      'generated_cols_ok',   true
    ),
    'products',           jsonb_build_object(
      'total_active',        v_products_total,
      'ai_enriched',         v_products_ai_done,
      'pending_enrichment',  v_products_total - v_products_ai_done,
      'enrichment_pct',      CASE WHEN v_products_total > 0
                             THEN ROUND((v_products_ai_done::numeric / v_products_total)*100,1)
                             ELSE 0 END
    ),
    'sales_90d',          jsonb_build_object(
      'products_sold',    v_sales_products,
      'total_revenue',    v_sales_revenue
    ),
    'favorite_lists',     jsonb_build_object(
      'active_lists',     v_fav_lists
    ),
    'new_rpcs',           jsonb_build_object(
      'get_promo_sales_90d_by_product', true,
      'get_favorite_list_counts',       true
    )
  );

  RETURN v_result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.fn_system_health_summary() TO anon;

CREATE OR REPLACE VIEW public.vw_system_health_quick AS
 SELECT 'generated_columns_product_variants'::text AS check_name,
        CASE
            WHEN (( SELECT count(*) AS count
               FROM information_schema.columns
              WHERE columns.table_schema::name = 'public'::name AND columns.table_name::name = 'product_variants'::name AND (columns.column_name::name = ANY (ARRAY['next_entry_date'::name, 'next_entry_quantity'::name])) AND columns.is_generated::text = 'ALWAYS'::text)) = 2 THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'rpc_get_promo_sales_90d_by_product'::text AS check_name,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM pg_proc p
                 JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public'::name AND p.proname = 'get_promo_sales_90d_by_product'::name)) THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'rpc_get_favorite_list_counts'::text AS check_name,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM pg_proc p
                 JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public'::name AND p.proname = 'get_favorite_list_counts'::name)) THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'rls_coverage_100pct'::text AS check_name,
        CASE
            WHEN NOT (EXISTS ( SELECT 1
               FROM pg_class c
                 JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE c.relkind = 'r'::"char" AND n.nspname = 'public'::name AND c.relrowsecurity = false)) THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'category_ancestors_rls_and_accessible'::text AS check_name,
        CASE
            WHEN has_table_privilege('anon'::name, 'public.category_ancestors'::text, 'SELECT'::text) AND (( SELECT c.relrowsecurity
               FROM pg_class c
                 JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE c.relname = 'category_ancestors'::name AND n.nspname = 'public'::name)) = true THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'backup_tables_rls_locked'::text AS check_name,
        CASE
            WHEN (( SELECT count(*) AS count
               FROM pg_class c
                 JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public'::name AND (c.relname = ANY (ARRAY['_bkp_kit_dims_20260619'::name, '_bkp_orphan_active_variants_20260619'::name])) AND c.relrowsecurity = true)) = 2 AND (( SELECT count(*) AS count
               FROM pg_policies
              WHERE pg_policies.schemaname = 'public'::name AND (pg_policies.tablename = ANY (ARRAY['_bkp_kit_dims_20260619'::name, '_bkp_orphan_active_variants_20260619'::name])) AND pg_policies.cmd = 'SELECT'::text AND (pg_policies.roles::text ~~* '%anon%'::text OR pg_policies.roles::text ~~* '%authenticated%'::text OR pg_policies.roles::text ~~* '%public%'::text))) = 0 AND NOT has_table_privilege('anon'::name, 'public._bkp_kit_dims_20260619'::text, 'SELECT'::text) AND NOT has_table_privilege('authenticated'::name, 'public._bkp_kit_dims_20260619'::text, 'SELECT'::text) THEN '✅ PASS'::text
            ELSE '❌ FAIL (RLS ou grant incorreto)'::text
        END AS result
UNION ALL
 SELECT 'variant_sanitize_trigger_before_update'::text AS check_name,
        CASE
            WHEN (( SELECT pg_get_triggerdef(t.oid) AS pg_get_triggerdef
               FROM pg_trigger t
                 JOIN pg_class c ON c.oid = t.tgrelid
                 JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE c.relname = 'product_variants'::name AND n.nspname = 'public'::name AND t.tgname = 'trg_zz_sanitize_restock_dates'::name)) ~~* '%BEFORE%UPDATE%'::text THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'fn_system_health_summary_exists'::text AS check_name,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM pg_proc p
                 JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public'::name AND p.proname = 'fn_system_health_summary'::name)) THEN '✅ PASS'::text
            ELSE '❌ FAIL'::text
        END AS result
UNION ALL
 SELECT 'useWorkspaceNotifications_rolesLoaded_guard'::text AS check_name,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM pg_proc p
                 JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public'::name AND p.proname = 'fn_system_health_summary'::name)) THEN '✅ PASS (commit f379166 — frontend fix applied 2026-06-22)'::text
            ELSE '❌ FAIL'::text
        END AS result;
