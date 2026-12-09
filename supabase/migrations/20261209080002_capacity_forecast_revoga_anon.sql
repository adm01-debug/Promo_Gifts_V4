-- Migration: 20261209080002_capacity_forecast_revoga_anon
-- Rollback: supabase/rollbacks/20261209080002_rollback.sql
--
-- Por que (órfã fn_capacity_forecast): a função projeta o crescimento de products, product_variants,
--   product_images e stock_snapshots e devolve o tamanho do banco, mas nenhuma tela a lia. Passa a
--   ser lida pelo card "Capacidade do banco" em /admin/observabilidade (AdminRoute).
--   O GRANT atual dá EXECUTE a anon: um visitante sem login conseguia pedir pg_database_size() e
--   contagens (a função é SECURITY INVOKER, então a RLS limita as contagens, mas o tamanho do banco
--   e o ritmo de crescimento ficavam públicos). Medido em 2026-12-09: anon, authenticated,
--   service_role e postgres têm EXECUTE.
-- O que muda: só ACL. REVOKE de PUBLIC e anon; authenticated e service_role mantêm EXECUTE
--   (a rota /admin/observabilidade é restrita a supervisor/dev pelo AdminRoute). Corpo e assinatura intactos.

REVOKE EXECUTE ON FUNCTION public.fn_capacity_forecast(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_capacity_forecast(integer) TO authenticated, service_role;

COMMENT ON FUNCTION public.fn_capacity_forecast(integer) IS
  'Previsão de crescimento para capacity planning (products, product_variants, product_images, stock_snapshots e tamanho do banco). '
  'Lida pelo card "Capacidade do banco" em /admin/observabilidade (useCapacityForecast). Sem EXECUTE para anon. '
  'Usage: SELECT * FROM fn_capacity_forecast(90);';
