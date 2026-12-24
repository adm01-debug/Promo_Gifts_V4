-- Rollback: 20261209080001_medallion_regressoes_e_historico_cobertura
-- Volta fn_dev_medallion_health ao corpo de 20261112120300 (sem regressions/history) e devolve o
-- GRANT de authenticated/anon em fn_check_coverage_regression. Nenhum dado é tocado.
-- Efeito no front: o bloco "Quedas de cobertura" mostra estado vazio.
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
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.fn_check_coverage_regression() TO anon, authenticated;
COMMENT ON FUNCTION public.fn_check_coverage_regression() IS NULL;
COMMENT ON FUNCTION public.fn_dev_medallion_health() IS
  'Saúde do pipeline Medallion para o MedallionPipelineCard (/admin/status, DevRoute): {coverage: vw_medallion_coverage[], progress: v_pipeline_progress[]}. Só papel dev (42501 para os demais). As views seguem sem SELECT para authenticated (20260716192234).';
