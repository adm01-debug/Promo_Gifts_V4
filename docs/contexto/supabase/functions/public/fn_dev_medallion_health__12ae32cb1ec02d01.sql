CREATE OR REPLACE FUNCTION public.fn_dev_medallion_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
$function$
