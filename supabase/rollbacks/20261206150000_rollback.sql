-- Rollback de 20261206150000_fn_system_alerts_list
-- Remove a RPC de leitura dos alertas. A view public.v_system_alerts não foi
-- alterada pela migration (segue com SELECT só para postgres/service_role),
-- então nada mais precisa ser desfeito.
DROP FUNCTION IF EXISTS public.fn_system_alerts_list();
