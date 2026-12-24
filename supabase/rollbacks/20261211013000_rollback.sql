-- Rollback de 20261211013000: devolve a `anon` o SELECT em mv_stock_velocity (estado de produção em 13/12).
GRANT SELECT ON public.mv_stock_velocity TO anon;
