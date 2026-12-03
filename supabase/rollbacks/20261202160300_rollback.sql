-- Rollback de 20261202160300_revoke_anon_execute_kit_maker_fns
-- Devolve o EXECUTE de `anon`/PUBLIC nas funções de cálculo do Kit Maker
-- (volta a deixar visitante não logado chamar os RPCs direto na API REST).
GRANT EXECUTE ON FUNCTION public.fn_calculate_kit_dimensions(uuid) TO PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_check_item_fits(uuid, uuid, numeric) TO PUBLIC, anon;
