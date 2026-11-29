CREATE OR REPLACE FUNCTION public.fn_ema_kpi_by_level(p_preferred_only boolean DEFAULT true)
 RETURNS TABLE(nivel_alerta text, prioridade integer, total_variantes bigint, avg_cobertura numeric, min_cobertura numeric)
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

  SELECT k.nivel_alerta::text,k.prioridade::integer,k.total_variantes,k.avg_cobertura,k.min_cobertura
  FROM public.mv_ema_kpi_by_level k ORDER BY k.prioridade;
END;
$function$
