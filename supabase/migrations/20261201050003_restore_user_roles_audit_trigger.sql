-- Migration: 20261201050003_restore_user_roles_audit_trigger
-- Toda mudança de papel (INSERT/UPDATE/DELETE em public.user_roles) volta a
-- gravar em public.admin_audit_log, qualquer que seja o caminho (front,
-- edge manage-users, RPC, signup, service_role).
--
-- Causa: a função public.audit_user_role_changes() (migration 20260426101707,
-- T28) existe em produção, mas os triggers que a chamavam
-- (trg_user_roles_audit_ins/_upd/_del) sumiram -- já não constam no baseline
-- 20261129030000 e nenhuma migration versionada os dropa. Hoje user_roles
-- só tem trg_ensure_seller_discount_limit e user_roles_sync_profile_role,
-- nenhum audita. O admin troca papel por UPDATE direto
-- (src/components/admin/users/useUserManagement.ts:83-86, liberado pela
-- policy user_roles_update_guarded) sem nenhum registro, e o painel
-- RoleAuditLogPanel (src/components/admin/users/RoleAuditLogPanel.tsx:9-11,
-- lê role.granted/role.changed/role.revoked) fica vazio. Achado do P0 #12
-- da auditoria de 2026-11-28.
--
-- Verificado ao vivo em 2026-12-01 (somente leitura):
--   - pg_trigger em user_roles: só os 2 triggers acima;
--   - audit_user_role_changes: SECURITY DEFINER, owner postgres,
--     proconfig {search_path=public}, EXECUTE só postgres/service_role;
--     grava user_id = COALESCE(auth.uid(), alvo), action
--     role.granted/role.changed/role.revoked, resource_type 'user_role',
--     details {target_user_id, old_role, new_role, op, source}; UPDATE sem
--     troca de role não grava; EXCEPTION WHEN OTHERS -> WARNING e devolve a
--     row (nunca aborta signup nem o fluxo service_role);
--   - admin_audit_log: sem FK nem CHECK (só PK), user_id NOT NULL, RLS não
--     forçada (owner postgres grava sem policy), nenhum trigger;
--   - 0 linhas de role em admin_audit_log.
--
-- Fix: recria um único trigger AFTER INSERT OR UPDATE OR DELETE chamando a
-- função existente (corpo inalterado) e fixa search_path = public, pg_temp.
--
-- Rollback: supabase/rollbacks/20261201050003_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.user_roles'::regclass AND NOT tgisinternal ORDER BY 1;
--     -- trg_ensure_seller_discount_limit, trg_user_roles_audit, user_roles_sync_profile_role
--   SELECT proconfig FROM pg_proc WHERE oid = 'public.audit_user_role_changes()'::regprocedure;
--     -- {"search_path=public, pg_temp"}
--   Após a próxima troca de papel:
--   SELECT action, source FROM admin_audit_log WHERE resource_type = 'user_role' ORDER BY created_at DESC LIMIT 5;

ALTER FUNCTION public.audit_user_role_changes() SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_user_roles_audit_ins ON public.user_roles;
DROP TRIGGER IF EXISTS trg_user_roles_audit_upd ON public.user_roles;
DROP TRIGGER IF EXISTS trg_user_roles_audit_del ON public.user_roles;
DROP TRIGGER IF EXISTS trg_user_roles_audit ON public.user_roles;

CREATE TRIGGER trg_user_roles_audit
AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.audit_user_role_changes();
