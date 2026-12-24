-- Migration: 20261209080001_medallion_regressoes_e_historico_cobertura
-- Rollback: supabase/rollbacks/20261209080001_rollback.sql
--
-- Por que (órfãos fn_check_coverage_regression e medallion_coverage_snapshots):
--   O cron medallion-coverage-daily grava 1 foto por dia por fornecedor/camada em
--   medallion_coverage_snapshots (1.770 linhas em 2026-12-09) e fn_check_coverage_regression()
--   compara a cobertura de hoje com o máximo dos últimos 7 dias (queda > 2 pontos). Ninguém
--   lia nenhuma das duas: o card "Pipeline Medalhão" (/admin/status) só mostra a cobertura de
--   hoje, sem histórico e sem alerta de queda. Medido em 2026-12-09: a função já devolve 1
--   regressão real.
--   Além disso fn_check_coverage_regression() é SECURITY INVOKER e lê vw_medallion_coverage,
--   sem SELECT para authenticated desde 20260716192234: para authenticated a chamada falha
--   mesmo com o GRANT. Chamada de dentro de uma RPC SECURITY DEFINER roda como o dono e funciona.
--
-- O que muda (menor privilégio, sem desfazer o hardening das views):
--   1. fn_dev_medallion_health() ganha duas chaves, sem alterar as duas existentes
--      (assinatura, volatilidade, guarda is_dev e grants iguais):
--        regressions: linhas de fn_check_coverage_regression()
--                     {fornecedor, camada, metrica, maximo_7d, atual, queda_pp}
--        history:     média diária da cobertura (média das 8 métricas) por camada, 30 dias,
--                     lida de medallion_coverage_snapshots {dia, camada, cobertura_media}
--   2. REVOKE EXECUTE de PUBLIC/anon/authenticated em fn_check_coverage_regression(): hoje o
--      GRANT existe mas a chamada falha por falta de SELECT na view; passa a ser lida só pela
--      RPC dev acima (e por service_role).
--   Consumida por MedallionPipelineCard em /admin/status.
-- A policy mcs_admin_read de medallion_coverage_snapshots NÃO é alterada aqui (decisão do dono).
-- search_path: public, pg_catalog, pg_temp (pg_temp por último; preflight E066 exige pg_temp).
-- Corpo anterior idêntico ao de 20261112120300 e ao vivo em 2026-12-09 (md5 de prosrc conferido).

CREATE OR REPLACE FUNCTION public.fn_dev_medallion_health()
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

  RETURN jsonb_build_object(
    'coverage',
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.fornecedor, c.camada)
         FROM public.vw_medallion_coverage c),
      '[]'::jsonb
    ),
    'progress',
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.fase)
         FROM public.v_pipeline_progress p),
      '[]'::jsonb
    ),
    'regressions',
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.queda_pp DESC, r.fornecedor, r.camada, r.metrica)
         FROM public.fn_check_coverage_regression() r),
      '[]'::jsonb
    ),
    'history',
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(h) ORDER BY h.dia, h.camada)
         FROM (
           SELECT (s.captured_at AT TIME ZONE 'UTC')::date AS dia,
                  s.camada,
                  round(avg(m.media), 1) AS cobertura_media
           FROM public.medallion_coverage_snapshots s
           CROSS JOIN LATERAL (
             SELECT avg(v) AS media
             FROM unnest(ARRAY[s.ncm_pct, s.materials_pct, s.tags_pct, s.meta_pct,
                               s.ipi_pct, s.description_pct, s.category_pct,
                               s.display_name_pct]) AS v
           ) m
           WHERE s.captured_at >= now() - interval '30 days'
             AND m.media IS NOT NULL
           GROUP BY 1, 2
         ) h),
      '[]'::jsonb
    )
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_medallion_health() IS
  'Saúde do pipeline Medallion para o MedallionPipelineCard (/admin/status): '
  '{coverage: vw_medallion_coverage[], progress: v_pipeline_progress[], '
  'regressions: fn_check_coverage_regression()[] (quedas > 2 pontos vs máximo de 7 dias), '
  'history: média diária de cobertura por camada nos últimos 30 dias (medallion_coverage_snapshots)[]}. '
  'Só papel dev (42501 para os demais). As views seguem sem SELECT para authenticated (20260716192234).';

REVOKE EXECUTE ON FUNCTION public.fn_dev_medallion_health() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_medallion_health() TO authenticated;

-- fn_check_coverage_regression(): INVOKER sobre view sem SELECT para authenticated; só é útil
-- chamada pela RPC dev acima ou por service_role.
REVOKE EXECUTE ON FUNCTION public.fn_check_coverage_regression() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.fn_check_coverage_regression() IS
  'Quedas de cobertura de enriquecimento (> 2 pontos) vs máximo dos últimos 7 dias em '
  'medallion_coverage_snapshots, por fornecedor/camada/métrica. Lida por fn_dev_medallion_health() '
  '(chave regressions, card Pipeline Medalhão em /admin/status); sem EXECUTE para anon/authenticated.';
