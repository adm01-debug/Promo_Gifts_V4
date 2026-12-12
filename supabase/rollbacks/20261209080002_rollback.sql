-- Rollback: 20261209080002_capacity_forecast_revoga_anon
-- Devolve o EXECUTE de anon (estado anterior) e o COMMENT original. Nenhum dado é tocado.
GRANT EXECUTE ON FUNCTION public.fn_capacity_forecast(integer) TO anon;
COMMENT ON FUNCTION public.fn_capacity_forecast(integer) IS
  'Previsão de crescimento para capacity planning. Usage: SELECT * FROM fn_capacity_forecast(90);';
