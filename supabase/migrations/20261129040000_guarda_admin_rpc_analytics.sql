-- ============================================================================
-- fix_version: 20261129040000_guarda_admin_rpc_analytics
-- Rollback: supabase/rollbacks/20261129040000_rollback.sql
-- approved-by: adm01-debug
--
-- RECONCILIACAO (2026-12-01): o DDL desta migration ja esta em producao —
-- as 6 funcoes tem a guarda `is_admin()` (conferido em pg_proc), aplicada
-- fora do ledger. Este arquivo e idempotente ("ja protegida" -> CONTINUE) e o
-- apply via db-apply-migration.yml so registra a versao em schema_migrations.
-- Trabalho original: PR #4250 (outra sessao), recriado em branch propria.
--
-- SINTOMA MEDIDO: o job live do `supabase-linter-gate` voltou a rodar em
-- 2026-11-29 (estava disabled_manually desde 14/11) e reprovou
-- `check-lint-0029-drift.mjs` com 16 funcoes SECURITY DEFINER fora da
-- allowlist. 8 sao `fn_admin_*` (ja chamam is_admin + RAISE) e 1 e
-- `fn_dev_ops_infra_telemetry` (ja exige is_dev). As 6 abaixo nao tinham
-- NENHUMA checagem de papel.
--
-- ESTADO CONFERIDO EM PRODUCAO (pg_proc / aclexplode / sonda REST):
--   - todas tem search_path fixo (sem risco P03 de pg_temp);
--   - nenhuma concede EXECUTE a PUBLIC nem a anon (401 medido);
--   - mas qualquer usuario `authenticated` - inclusive conta de cliente final
--     criada no site - executava telemetria de custo, KPI de margem por
--     fornecedor, previsao de ruptura e cenarios what-if, sem filtro de
--     organizacao.
--
-- ESCOPO: as 6 funcoes viram LANGUAGE sql com a mesma assinatura e o mesmo
-- corpo, agora protegidas por `is_admin()`. Nenhum grant, search_path ou
-- assinatura alterado; chamada de admin continua identica.
-- ============================================================================

DO $guard$
DECLARE
  v_sigs text[] := ARRAY[
    'public.fn_ema_coverage_stats()',
    'public.fn_ema_kpi_by_level(boolean)',
    'public.fn_ruptura_forecast_7_15_30()',
    'public.fn_supplier_risk_breakdown(boolean)',
    'public.fn_variant_sparkline(uuid, integer)',
    'public.fn_whatif_scenario(numeric, text, uuid)'
  ];
  v_sig    text;
  v_oid    oid;
  v_src    text;
  v_header text;
  v_newdef text;
BEGIN
  FOREACH v_sig IN ARRAY v_sigs LOOP
    v_oid := to_regprocedure(v_sig);

    IF v_oid IS NULL THEN
      RAISE NOTICE 'ignorada (nao existe): %', v_sig;
      CONTINUE;
    END IF;

    v_src := (SELECT prosrc FROM pg_proc WHERE oid = v_oid);

    IF position('is_admin' in v_src) > 0 THEN
      RAISE NOTICE 'ja protegida: %', v_sig;
      CONTINUE;
    END IF;

    IF position('RETURN QUERY' in v_src) > 0 THEN
      RAISE NOTICE 'ja convertida para wrapper: %', v_sig;
      CONTINUE;
    END IF;

    v_header := replace(pg_get_functiondef(v_oid), 'LANGUAGE sql', 'LANGUAGE plpgsql');

    -- Troca apenas a linha "AS $tag$" ate o "$tag$" final pelo wrapper plpgsql.
    v_newdef := regexp_replace(
      v_header,
      'AS\s+\$([a-zA-Z_]*)\$.*\$[a-zA-Z_]*\$\s*$',
      E'AS $wrap$\nBEGIN\n  IF NOT public.is_admin() THEN\n    RAISE EXCEPTION \'acesso negado: funcao analitica requer papel admin\'\n      USING ERRCODE = \'42501\';\n  END IF;\n  RETURN QUERY\n' || regexp_replace(v_src, ';\s*$', '') || E';\nEND;\n$wrap$',
      's'
    );

    IF v_newdef = v_header THEN
      RAISE EXCEPTION 'nao foi possivel reescrever o corpo de %', v_sig;
    END IF;


    EXECUTE v_newdef;
    RAISE NOTICE 'guarda aplicada: %', v_sig;
  END LOOP;
END
$guard$;

-- ---------------------------------------------------------------------------
-- Post-check: guarda presente e superficie inalterada.
-- ---------------------------------------------------------------------------
DO $verify$
DECLARE
  v_sig text;
  v_n   int := 0;
  v_oid oid;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
      'public.fn_ema_coverage_stats()',
      'public.fn_ema_kpi_by_level(boolean)',
      'public.fn_ruptura_forecast_7_15_30()',
      'public.fn_supplier_risk_breakdown(boolean)',
      'public.fn_variant_sparkline(uuid, integer)',
      'public.fn_whatif_scenario(numeric, text, uuid)']
  LOOP
    v_oid := to_regprocedure(v_sig);
    IF v_oid IS NULL THEN CONTINUE; END IF;

    IF position('is_admin' in pg_get_functiondef(v_oid)) = 0 THEN
      RAISE EXCEPTION 'guarda ausente em %', v_sig;
    END IF;
    IF has_function_privilege('anon', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon passou a ter EXECUTE em % (superficie ampliada)', v_sig;
    END IF;
    IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS NULL THEN
      RAISE EXCEPTION 'search_path foi perdido em %', v_sig;
    END IF;
    v_n := v_n + 1;
  END LOOP;

  RAISE NOTICE 'OK: % funcoes analiticas com guarda admin, search_path intacto e anon bloqueado', v_n;
END
$verify$;
