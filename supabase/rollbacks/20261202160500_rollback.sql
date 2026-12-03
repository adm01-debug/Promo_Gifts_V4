-- Rollback de 20261202160500_mcp_key_auto_revoke_trigger_user_roles
-- Remove o gatilho e devolve o estado de drift: a função
-- public.trg_auto_revoke_mcp_on_role_loss() continua existindo sem gatilho,
-- e perder o papel `dev` volta a não revogar chave MCP de escopo '*'.
DROP TRIGGER IF EXISTS trg_user_roles_auto_revoke_mcp ON public.user_roles;
