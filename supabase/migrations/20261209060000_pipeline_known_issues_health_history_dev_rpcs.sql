-- Migration: 20261209060000_pipeline_known_issues_health_history_dev_rpcs
-- Liga duas tabelas órfãs do pipeline à tela /admin/status (SystemStatusPage, DevRoute):
--   * pipeline_known_issues  (8 linhas: bugs conhecidos do pipeline, 3 de severidade alta abertos)
--   * pipeline_health_log    (43 linhas: foto de 4 em 4 h do fn_run_pipeline_health_check, 7 dias)
--
-- Rollback: supabase/rollbacks/20261209060000_rollback.sql
-- (DROP FUNCTION das duas RPCs; nenhuma tabela nem dado é tocado.)
--
-- Causa: as duas tabelas são deny-all para authenticated/anon (policy rls_infra_deny_public;
-- só service_role/MCP leem), então nenhuma tela as lê. Ninguém via os bugs conhecidos nem a
-- tendência do health check. Mesma solução do fn_dev_medallion_health (20261112120300):
-- RPC SECURITY DEFINER de leitura, guarda de papel dev DENTRO da função (42501 para os demais),
-- search_path fixo com pg_temp, REVOKE de PUBLIC/anon. As tabelas seguem sem grant/policy novo.

-- 1) Bugs conhecidos do pipeline, mais recentes primeiro (abertos antes dos corrigidos).
CREATE OR REPLACE FUNCTION public.fn_dev_pipeline_known_issues(p_status text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
               jsonb_build_object(
                 'id', k.id,
                 'bug_id', k.bug_id,
                 'severity', k.severity,
                 'status', k.status,
                 'layer', k.layer,
                 'table_affected', k.table_affected,
                 'column_affected', k.column_affected,
                 'title', k.title,
                 'description', k.description,
                 'root_cause', k.root_cause,
                 'fix_instructions', k.fix_instructions,
                 'detected_at', k.detected_at,
                 'fixed_at', k.fixed_at,
                 'supplier_name', s.name
               )
               ORDER BY (k.status = 'open') DESC,
                        CASE k.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
                        k.detected_at DESC
             )
        FROM public.pipeline_known_issues k
        LEFT JOIN public.suppliers s ON s.id = k.supplier_id
       WHERE p_status IS NULL OR k.status = p_status
    ),
    '[]'::jsonb
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_pipeline_known_issues(text) IS
  'Bugs conhecidos do pipeline (pipeline_known_issues) para o cartão de /admin/status (DevRoute). '
  'Só papel dev (42501 para os demais). p_status filtra por status (open/fixed...). A tabela segue '
  'deny-all para authenticated (rls_infra_deny_public).';

REVOKE EXECUTE ON FUNCTION public.fn_dev_pipeline_known_issues(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_pipeline_known_issues(text) TO authenticated;

-- 2) Histórico do health check do pipeline (checked_at desc, no máximo p_limit linhas).
CREATE OR REPLACE FUNCTION public.fn_dev_pipeline_health_history(p_limit integer DEFAULT 42)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 42), 1), 200);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
               jsonb_build_object(
                 'checked_at', h.checked_at,
                 'critical_count', h.critical_count,
                 'warning_count', h.warning_count,
                 'ok_count', h.ok_count,
                 'results', h.results
               )
               ORDER BY h.checked_at DESC
             )
        FROM (
          SELECT checked_at, critical_count, warning_count, ok_count, results
            FROM public.pipeline_health_log
           ORDER BY checked_at DESC
           LIMIT v_limit
        ) h
    ),
    '[]'::jsonb
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_pipeline_health_history(integer) IS
  'Histórico de até p_limit (1..200, padrão 42 = 7 dias a cada 4 h) execuções do health check do '
  'pipeline (pipeline_health_log) para /admin/status (DevRoute). Só papel dev (42501 para os '
  'demais). A tabela segue service_role-only.';

REVOKE EXECUTE ON FUNCTION public.fn_dev_pipeline_health_history(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_pipeline_health_history(integer) TO authenticated;
