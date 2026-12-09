-- Rollback: 20261209100000_orfaos_orcamentos_pedidos_gravacao
-- Remove o wrapper de saúde da gravação e devolve o EXECUTE de anon à validação de dimensões
-- (estado anterior medido em 2026-12-09: postgres, authenticated, service_role e anon).
-- Efeito no front: EngravingHealthHeader recebe erro e some; a validação de dimensões do
-- orçamento continua funcionando para usuários logados.
DROP FUNCTION IF EXISTS public.admin_health_check_gravacao();
GRANT EXECUTE ON FUNCTION public.fn_validate_print_area_dimensions(uuid, numeric, numeric) TO anon;
