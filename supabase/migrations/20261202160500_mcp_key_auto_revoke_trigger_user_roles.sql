-- Migration: 20261202160500_mcp_key_auto_revoke_trigger_user_roles
-- Religa a revogação automática de chave MCP FULL quando o criador perde o
-- papel `dev`: a função existe em produção, o gatilho não.
--
-- Causa: 20260426122751 criou `public.trg_auto_revoke_mcp_on_role_loss()` e o
-- gatilho `trg_user_roles_auto_revoke_mcp` em `public.user_roles`. A versão
-- consta aplicada (`supabase_migrations.schema_migrations` => 20260426122751),
-- a função existe (`pg_proc` => trg_auto_revoke_mcp_on_role_loss,
-- auto_revoke_orphan_full_keys), mas o gatilho não: `pg_trigger` não-interno
-- em `public.user_roles` traz só trg_ensure_seller_discount_limit,
-- trg_user_roles_audit e user_roles_sync_profile_role. Nada no repositório
-- derruba o gatilho — é drift do banco contra a migration registrada.
--
-- Efeito hoje: perder o papel `dev` não revoga chave MCP com escopo '*'.
-- `select count(*) from public.mcp_api_keys` => 0, então não há chave órfã
-- agora; o furo abre na primeira chave FULL emitida.
--
-- Cobertura: DELETE da linha de papel (como em 20260426122751) e UPDATE da
-- coluna `role`. O UPDATE é necessário porque trocar `dev` -> outro papel na
-- mesma linha perde o papel sem DELETE. A função já trata os dois casos: sai
-- cedo quando `OLD.role` não era `dev` e confere em `public.user_roles` se o
-- usuário ainda tem `dev` por outra linha antes de revogar.
--
-- Rollback: supabase/rollbacks/20261202160500_rollback.sql

DROP TRIGGER IF EXISTS trg_user_roles_auto_revoke_mcp ON public.user_roles;

CREATE TRIGGER trg_user_roles_auto_revoke_mcp
  AFTER DELETE OR UPDATE OF role ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_auto_revoke_mcp_on_role_loss();
