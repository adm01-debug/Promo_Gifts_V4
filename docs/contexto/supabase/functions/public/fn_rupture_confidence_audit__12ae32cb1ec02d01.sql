CREATE OR REPLACE FUNCTION public.fn_rupture_confidence_audit()
 RETURNS TABLE(supplier_name text, nivel_alerta text, confidence_level text, total_vss bigint, insuficiente bigint, baixa bigint, media bigint, alta bigint, pct_confianca_alta_media numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'acesso negado: funcao analitica requer papel admin'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT v.supplier_name::text, v.nivel_alerta::text, v.confidence_level::text,
           v.total_vss, v.insuficiente, v.baixa, v.media, v.alta,
           v.pct_confianca_alta_media
      FROM public.vw_rupture_confidence_audit v;
END;
$function$
