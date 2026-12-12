-- Rollback de 20261207012000_fecha_custo_fornecedor_para_vendedor
-- Reabre o SELECT de tabela para authenticated (volta a expor cost_price_*) e
-- remove a RPC com guard de papel. Os GRANT de coluna somem junto com o GRANT de
-- tabela, porque o privilegio de tabela cobre todas as colunas.
BEGIN;

GRANT SELECT ON TABLE public.stock_daily_summary TO authenticated;
GRANT SELECT ON TABLE public.stock_snapshots     TO authenticated;

REVOKE ALL ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) FROM authenticated;
REVOKE ALL ON FUNCTION public.fn_stock_cost_history(uuid, integer, uuid) FROM service_role;
DROP FUNCTION IF EXISTS public.fn_stock_cost_history(uuid, integer, uuid);

COMMIT;
