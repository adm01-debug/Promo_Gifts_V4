CREATE OR REPLACE FUNCTION public.fn_refresh_mv_catalogo()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'analytics', 'pg_temp'
 SET work_mem TO '64MB'
AS $function$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_cards;
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_compositions;
  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_material_group_stats;
  -- sem índice único utilizável na definição original: refresh normal (milissegundos; mantém o comportamento de antes)
  REFRESH MATERIALIZED VIEW analytics.categories_tree_visual;
  RAISE LOG '[fn_refresh_mv_catalogo] Concluído (4 MVs) em %', clock_timestamp();
END;
$function$
