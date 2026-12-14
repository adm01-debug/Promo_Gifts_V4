CREATE OR REPLACE FUNCTION public.fn_refresh_mv_analytics()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'analytics', 'pg_temp'
 SET work_mem TO '64MB'
AS $function$
DECLARE
  v_vel_proprio boolean := false;
  v_int_proprio boolean := false;
BEGIN
  -- Só pula quando VÊ um cron ativo dedicado à MV (cron 259 / cron 144). Sem pg_cron, sem visibilidade ou cron inativo: refaz
  -- (o erro para o lado seguro é refazer à toa, nunca deixar a MV sem refresh).
  IF to_regclass('cron.job') IS NOT NULL THEN
    SELECT coalesce(bool_or(position('REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_stock_velocity' IN j.command) > 0), false),
           coalesce(bool_or(position('REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence' IN j.command) > 0), false)
      INTO v_vel_proprio, v_int_proprio
      FROM cron.job j
     WHERE j.active;
  END IF;

  REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_media_health;
  IF v_vel_proprio THEN
    RAISE LOG '[fn_refresh_mv_analytics] mv_stock_velocity pulada: cron próprio ativo';
  ELSE
    REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_stock_velocity;
  END IF;
  IF v_int_proprio THEN
    RAISE LOG '[fn_refresh_mv_analytics] mv_product_intelligence pulada: cron próprio ativo';
  ELSE
    REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence;
  END IF;
  RAISE LOG '[fn_refresh_mv_analytics] Concluído (velocity própria=%, intelligence própria=%) em %', v_vel_proprio, v_int_proprio, clock_timestamp();
END;
$function$
