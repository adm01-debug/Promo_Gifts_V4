CREATE OR REPLACE FUNCTION public.fn_seo_dashboard()
 RETURNS TABLE(entidade text, total bigint, pct_com_slug numeric, pct_com_meta_title numeric, pct_com_meta_description numeric, pct_com_ai_title numeric, pct_com_ai_summary numeric, pct_com_schema_json numeric, score_medio numeric, distribuicao_scores text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.entidade, v.total,
           v.pct_com_slug, v.pct_com_meta_title, v.pct_com_meta_description,
           v.pct_com_ai_title, v.pct_com_ai_summary, v.pct_com_schema_json,
           v.score_medio, v.distribuicao_scores
      FROM public.vw_seo_dashboard v;
END;
$function$
