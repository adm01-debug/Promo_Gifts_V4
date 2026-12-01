-- Rollback de 20261201050003_restore_user_roles_audit_trigger
-- Restaura o estado de produção de 2026-12-01: user_roles sem trigger de
-- auditoria e audit_user_role_changes com search_path = public.
-- NAO usar em condições normais: mudanças de papel voltam a não ser auditadas.

DROP TRIGGER IF EXISTS trg_user_roles_audit ON public.user_roles;

ALTER FUNCTION public.audit_user_role_changes() SET search_path TO 'public';
