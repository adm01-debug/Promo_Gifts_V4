BEGIN;
-- A: concede o que producao NAO tem -> diff esperado: revoke (se direcao shadow->remoto)
GRANT SELECT ON TABLE public.stock_daily_summary TO authenticated;
-- B: revoga o que producao TEM -> diff esperado: grant (se direcao shadow->remoto)
REVOKE SELECT ON TABLE supplier_stricker.colors FROM service_role;
COMMIT;
