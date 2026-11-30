-- Rollback: 20261128211500_mirror_mcp_kv_vault_search_path
-- Reverte a POSICAO DO REPOSITORIO, nao producao.
--
-- Esta migration e um espelho: reescreveu no replay o estado que producao ja
-- tinha (checagem via Vault). Desfazer no banco real voltaria ao segredo
-- literal hardcoded, que foi REVOGADO e NAO deve ser restaurado.
--
-- Uso previsto: apenas em ambiente de replay/sombra, para reproduzir o estado
-- anterior a esta migration.
--
-- ATENCAO: requer que `public.mcp_kv.lock_until` exista (criada em
-- 20260616211558_mcp_kv_refresh_lock.sql).
DROP FUNCTION IF EXISTS public.mcp_kv_try_lock(text, text, integer);
DROP FUNCTION IF EXISTS public.mcp_kv_set(text, text, jsonb);
DROP FUNCTION IF EXISTS public.mcp_kv_get(text, text);
DROP FUNCTION IF EXISTS public.mcp_kv_check_secret(text);