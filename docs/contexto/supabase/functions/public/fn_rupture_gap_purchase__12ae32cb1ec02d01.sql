CREATE OR REPLACE FUNCTION public.fn_rupture_gap_purchase()
 RETURNS TABLE(supplier_id uuid, supplier_name text, nivel_alerta text, total_skus bigint, total_gap_unidades bigint, valor_compra_estimado_r numeric, pior_cobertura_dias numeric, maior_ema_diaria numeric, skus_com_anomalia bigint, avg_score numeric, max_score numeric)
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
    SELECT v.supplier_id, v.supplier_name::text, v.nivel_alerta::text,
           v.total_skus, v.total_gap_unidades, v.valor_compra_estimado_r,
           v.pior_cobertura_dias, v.maior_ema_diaria, v.skus_com_anomalia,
           v.avg_score, v.max_score
      FROM public.vw_rupture_gap_purchase v;
END;
$function$
