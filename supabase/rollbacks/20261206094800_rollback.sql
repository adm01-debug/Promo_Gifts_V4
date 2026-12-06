-- Rollback de 20261206094800_vw_packaging_health_leitura_admin.sql
-- Devolve vw_packaging_health ao estado anterior: sem GRANT de aplicacao
-- (apenas postgres e service_role) e sem comentario.

REVOKE SELECT ON public.vw_packaging_health FROM authenticated;

COMMENT ON VIEW public.vw_packaging_health IS NULL;
