-- Rollback de 20261201105600_revoke_authenticated_execute_fn_log_price_change
-- Devolve o EXECUTE de `authenticated` concedido por 20261201000849
-- (volta a disparar o lint 0029 no Supabase Linter Gate).
GRANT EXECUTE ON FUNCTION public.fn_log_price_change() TO authenticated;
