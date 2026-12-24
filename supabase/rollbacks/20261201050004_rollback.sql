-- Rollback de 20261201050004_revoke_zapp_catalog_stats_authenticated
-- Restaura o estado de produção medido em 2026-12-01:
--   proacl = {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- NAO usar em condições normais: volta a deixar qualquer usuário logado
-- executar uma função SECURITY DEFINER sem necessidade (lint 0029).

GRANT EXECUTE ON FUNCTION public.zapp_catalog_stats() TO authenticated;
