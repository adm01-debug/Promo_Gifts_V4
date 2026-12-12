-- Migration: 20261206094500_saude_banco_para_de_mentir
-- Rollback: supabase/rollbacks/20261206094500_rollback.sql
--
-- Causa (medida em producao, 2026-12-06):
--
--   1. `public.fn_system_health_summary()` ABORTA sempre. O check 6 chama
--      `has_table_privilege('anon','public._bkp_kit_dims_20260619','SELECT')`
--      e essa tabela nao existe mais: `to_regclass('public._bkp_kit_dims_20260619')`
--      devolve NULL. Resultado: ERROR 42P01 em toda chamada. A funcao que deveria
--      dizer se o sistema esta de pe nunca responde.
--
--   2. `public.vw_system_health_quick` tem 9 checks e tres deles nao medem nada:
--      - `fn_system_health_summary_exists` testa so a EXISTENCIA da funcao, e
--        por isso reporta PASS enquanto a funcao esta quebrada (item 1);
--      - `useWorkspaceNotifications_rolesLoaded_guard` diz respeito ao frontend
--        mas a condicao avaliada e, de novo, "fn_system_health_summary existe":
--        PASS fixo, nao verifica nada;
--      - `backup_tables_rls_locked` aponta para `_bkp_kit_dims_20260619` e
--        `_bkp_orphan_active_variants_20260619`, as duas apagadas; hoje reporta
--        FAIL sobre tabelas que nao existem, enquanto as duas tabelas de backup
--        reais (`_bkp_categoria_20261205`, `_bkp_kit_material_20261205`) nao sao
--        olhadas por ninguem.
--      - `generated_columns_product_variants` exige `is_generated = 'ALWAYS'` em
--        next_entry_date/next_entry_quantity, mas a propria
--        `fn_system_health_summary` registra (BUG-HSC-1) que essas colunas sao
--        preenchidas por trigger de proposito. O check contradiz a arquitetura
--        e falha sempre.
--
--   3. `fn_system_health_summary` tem EXECUTE para `anon`. A funcao devolve
--      faturamento de 90 dias (`sales_90d.total_revenue`). Hoje nao vaza porque
--      ela sempre estoura, mas consertar o item 1 sem mexer no grant abriria
--      faturamento para visitante nao logado.
--
--   4. Nenhuma tela le nada disso: `grep -rn` em src/ e supabase/functions/ por
--      `fn_system_health_summary` e `vw_system_health_quick` devolve apenas
--      `src/integrations/supabase/types.ts`. A view tem SELECT so para postgres
--      e service_role, logo o frontend nao conseguiria ler nem se tentasse.
--
--   Estado estrutural real hoje (medido): 0 tabelas sem RLS, 4/4 tabelas
--   criticas, 2/2 RPCs, indice parcial presente, trigger BEFORE UPDATE correto,
--   2 tabelas de backup e nenhuma delas com SELECT para anon ou authenticated.
--   Ou seja: o banco esta saudavel e o painel nao conseguia dizer isso.
--
-- Correcao:
--   1. `fn_system_health_summary`: check 1 passa a exigir as 4 tabelas criticas
--      (antes um `EXISTS ... IN (...)` passava com uma so) e o check 6 passa a
--      valer para QUALQUER tabela `_bkp%` do schema public, sem nome fixo.
--   2. `vw_system_health_quick`: checks genericos, remocao dos dois checks que
--      reportavam PASS sem medir, e o check de colunas alinhado a arquitetura
--      de trigger. Mesmas duas colunas (check_name, result), logo OR REPLACE.
--   3. `REVOKE EXECUTE ... FROM anon` em fn_system_health_summary.
--   4. `fn_system_health_overview()`: RPC para a tela, so admin, que CHAMA a
--      funcao de resumo dentro de um bloco EXCEPTION — se ela voltar a quebrar,
--      a tela mostra o erro em vez de mostrar verde.
--
--   Sobre `category_ancestors`: o check antigo exigia `has_table_privilege('anon',
--   ...)` = true. Hoje e false, e nenhum consumidor precisa disso — nada em src/
--   le a tabela, `fn_rebuild_category_ancestors` e SECURITY DEFINER e as outras
--   duas rodam como authenticated/trigger. Conceder SELECT para anon seria ABRIR
--   acesso por causa de um check velho, o contrario de corrigir. O check passa a
--   exigir o estado de menor privilegio: RLS habilitada e SEM grant para anon.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Resumo de saude: sem tabela fantasma, check 1 exigindo as 4 tabelas
-- ─────────────────────────────────────────────────────────────────────────────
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
  v_bkp_total       int;
  v_bkp_exposed     int;
BEGIN
  -- Check 1: as QUATRO tabelas criticas existem (antes bastava uma)
  IF (SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('products','product_variants','product_images','orders')) = 4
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

  -- Check 6: NENHUMA tabela de backup (_bkp%) com SELECT para anon ou authenticated.
  -- Generico de proposito: a versao anterior citava _bkp_kit_dims_20260619, que foi
  -- apagada, e has_table_privilege sobre tabela inexistente aborta a funcao (42P01).
  SELECT COUNT(*),
         COUNT(*) FILTER (
           WHERE has_table_privilege('anon', 'public.'||quote_ident(c.relname), 'SELECT')
              OR has_table_privilege('authenticated', 'public.'||quote_ident(c.relname), 'SELECT')
         )
    INTO v_bkp_total, v_bkp_exposed
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE '\_bkp%';

  IF v_bkp_exposed = 0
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
    'backup_tables',      jsonb_build_object(
      'total',              v_bkp_total,
      'exposed',            v_bkp_exposed,
      'healthy',            v_bkp_exposed = 0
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

-- Faturamento de 90 dias nao e assunto de visitante nao logado.
REVOKE EXECUTE ON FUNCTION public.fn_system_health_summary() FROM anon;
REVOKE EXECUTE ON FUNCTION public.fn_system_health_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_system_health_summary() TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. View de checks: generica, sem check tautologico e sem check de frontend
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.vw_system_health_quick AS
SELECT 'tabelas_criticas_existem'::text AS check_name,
       CASE WHEN (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE n.nspname = 'public'
                     AND c.relname = ANY (ARRAY['products','product_variants','product_images','orders'])) = 4
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END AS result
UNION ALL
SELECT 'colunas_restock_product_variants'::text,
       CASE WHEN (SELECT count(*) FROM information_schema.columns
                   WHERE columns.table_schema::name = 'public'::name
                     AND columns.table_name::name = 'product_variants'::name
                     AND columns.column_name::name = ANY (ARRAY['next_entry_date'::name,'next_entry_quantity'::name])) = 2
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'rpc_get_promo_sales_90d_by_product'::text,
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                          WHERE n.nspname = 'public'::name AND p.proname = 'get_promo_sales_90d_by_product'::name)
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'rpc_get_favorite_list_counts'::text,
       CASE WHEN EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                          WHERE n.nspname = 'public'::name AND p.proname = 'get_favorite_list_counts'::name)
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'rls_coverage_100pct'::text,
       CASE WHEN NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                              WHERE c.relkind = 'r'::"char" AND n.nspname = 'public'::name
                                AND c.relrowsecurity = false)
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'indice_parcial_restock'::text,
       CASE WHEN EXISTS (SELECT 1 FROM pg_indexes
                          WHERE pg_indexes.schemaname = 'public'::name
                            AND pg_indexes.tablename = 'product_variants'::name
                            AND pg_indexes.indexname = 'idx_pv_next_entry_date_nonnull'::name)
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'trigger_sanitize_restock_before_update'::text,
       CASE WHEN (SELECT pg_get_triggerdef(t.oid) FROM pg_trigger t
                    JOIN pg_class c ON c.oid = t.tgrelid
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE c.relname = 'product_variants'::name AND n.nspname = 'public'::name
                     AND t.tgname = 'trg_zz_sanitize_restock_dates'::name) ILIKE '%BEFORE%UPDATE%'
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END
UNION ALL
SELECT 'tabelas_backup_sem_acesso_publico'::text,
       CASE WHEN (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE n.nspname = 'public'::name AND c.relkind = 'r'::"char"
                     AND c.relname LIKE '\_bkp%'
                     AND (has_table_privilege('anon'::name, ('public.'||quote_ident(c.relname))::text, 'SELECT'::text)
                       OR has_table_privilege('authenticated'::name, ('public.'||quote_ident(c.relname))::text, 'SELECT'::text))) = 0
            THEN '✅ PASS'::text ELSE '❌ FAIL (tabela de backup legivel por anon/authenticated)'::text END
UNION ALL
SELECT 'category_ancestors_rls_sem_anon'::text,
       CASE WHEN (SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE c.relname = 'category_ancestors'::name AND n.nspname = 'public'::name) = true
                 AND NOT has_table_privilege('anon'::name, 'public.category_ancestors'::text, 'SELECT'::text)
            THEN '✅ PASS'::text ELSE '❌ FAIL'::text END;

COMMENT ON VIEW public.vw_system_health_quick IS
  'Checks estruturais do banco, um por linha. Generica de proposito: nao cita tabela de backup por nome (as antigas foram apagadas e has_table_privilege sobre tabela inexistente aborta). O teste de que fn_system_health_summary REALMENTE roda fica em fn_system_health_overview, que a chama dentro de bloco EXCEPTION.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. RPC da tela: so admin, e diz a verdade se o resumo voltar a quebrar
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_system_health_overview()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_summary       jsonb;
  v_summary_error text;
  v_checks        json;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_summary := public.fn_system_health_summary();
  EXCEPTION WHEN OTHERS THEN
    v_summary       := NULL;
    v_summary_error := SQLSTATE || ': ' || SQLERRM;
  END;

  SELECT COALESCE(json_agg(json_build_object('nome', q.check_name, 'resultado', q.result)
                           ORDER BY q.check_name), '[]'::json)
    INTO v_checks
  FROM public.vw_system_health_quick q;

  RETURN json_build_object(
    'generated_at',  now(),
    'summary',       v_summary,
    'summary_error', v_summary_error,
    'checks',        v_checks
  );
END;
$function$;

COMMENT ON FUNCTION public.fn_system_health_overview() IS
  'Saude do banco para /admin/saude-banco: o resumo de fn_system_health_summary (ou o erro exato dela) mais os checks de vw_system_health_quick. SECURITY DEFINER porque a view tem SELECT apenas para postgres/service_role; a checagem de admin fica dentro da funcao.';

REVOKE ALL ON FUNCTION public.fn_system_health_overview() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_system_health_overview() TO authenticated;
