-- Migration: 20261202160300_revoke_anon_execute_kit_maker_fns
-- Tira o EXECUTE de `anon` (e de PUBLIC) das funções de cálculo do Kit Maker
-- `public.fn_calculate_kit_dimensions(uuid)` e
-- `public.fn_check_item_fits(uuid,uuid,numeric)`.
--
-- Causa: as duas nasceram com o GRANT padrão do template Supabase
-- (`GRANT ALL ON FUNCTION ... TO anon, authenticated, service_role`, ver
-- supabase/baseline/20261129030000_baseline_schema.sql). Medido em produção
-- (doufsxqlfjyuvxuezpln) em 2026-12-02 via pg_proc.proacl:
--   fn_calculate_kit_dimensions(uuid) -> {=X/postgres,postgres,anon,authenticated,service_role}
--   fn_check_item_fits(uuid,uuid,numeric) -> {postgres,authenticated,service_role,anon}
-- Ou seja, visitante não logado pode chamar o cálculo de dimensões/encaixe do
-- kit direto na API REST (`/rest/v1/rpc/...`).
--
-- Por que é seguro: nenhuma rota pública usa as duas funções. O único chamador
-- no front é src/hooks/kit-builder/useKitFitsValidation.ts:42
-- (`supabase.rpc('fn_check_item_fits')`), consumido por
-- src/pages/kit-builder/useKitBuilderQuote.ts:25, sob `/montar-kit` — rota
-- montada dentro de `<ProtectedRoute />` (src/routes/AppRoutes.tsx:175-180,
-- src/routes/tools-routes.tsx:79). `fn_calculate_kit_dimensions` não tem
-- chamador em src/ nem em supabase/functions/ (só o tipo gerado em
-- src/integrations/supabase/types.ts:59931). `authenticated` e `service_role`
-- mantêm o EXECUTE.
--
-- Rollback: supabase/rollbacks/20261202160300_rollback.sql

REVOKE EXECUTE ON FUNCTION public.fn_calculate_kit_dimensions(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_check_item_fits(uuid, uuid, numeric) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fn_calculate_kit_dimensions(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_check_item_fits(uuid, uuid, numeric) TO authenticated, service_role;
