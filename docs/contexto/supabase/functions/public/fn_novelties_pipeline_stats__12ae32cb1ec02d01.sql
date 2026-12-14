CREATE OR REPLACE FUNCTION public.fn_novelties_pipeline_stats()
 RETURNS TABLE(total bigint, vigentes bigint, destaques_vigentes bigint, destaques_qualquer bigint, expirando_7d bigint, inativas bigint, sem_imagem bigint, sem_preco bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT COUNT(*)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND (n.expires_at IS NULL OR n.expires_at > now()))::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND n.is_highlighted)::bigint,
           COUNT(*) FILTER (WHERE n.is_highlighted)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND n.expires_at IS NOT NULL
                              AND n.expires_at > now()
                              AND n.expires_at <= now() + INTERVAL '7 days')::bigint,
           COUNT(*) FILTER (WHERE NOT n.is_active)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND p.primary_image_url IS NULL)::bigint,
           COUNT(*) FILTER (WHERE n.is_active AND COALESCE(p.sale_price, 0) = 0)::bigint
      FROM public.product_novelties n
      JOIN public.products p ON p.id = n.product_id;
END;
$function$
