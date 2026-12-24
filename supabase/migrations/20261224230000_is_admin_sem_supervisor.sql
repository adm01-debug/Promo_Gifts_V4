-- Migration: 20261224230000_is_admin_sem_supervisor
-- Supervisor deixa de ser administrador no banco (risco R8 do anexo GESTAO-DE-ACESSOS; inventário E010/ACE-16).
--
-- Rollback: supabase/rollbacks/20261224230000_rollback.sql
--
-- Causa (medida em produção, somente leitura, 13/12/2026, pg_get_functiondef/pg_policies):
--  - public.is_admin() e public.is_admin(uuid) eram só `SELECT public.is_supervisor_or_above(...)`, ou seja,
--    papéis dev, supervisor, admin e manager. Supervisor passava em 41 policies e 21 funções que exigem
--    administrador (system_settings, security_settings, outbound_webhooks, organization_members, freight_settings,
--    revogação de chaves MCP, force_logout_all_users, clean_old_audit_logs, correção de código Promo...).
--  - user_roles_insert_guarded / user_roles_update_guarded aceitavam quem chama com papel supervisor e
--    user_roles_update_guarded / user_roles_delete_guarded usavam is_admin_or_above (= supervisor ou acima):
--    um supervisor podia gravar o papel 'admin' para si mesmo, rebaixar ou remover um admin.
--
-- O que muda (só supervisor sai; dev, admin e manager continuam exatamente como antes):
--  - is_admin(uuid) = papel dev, admin ou manager. Passa a SECURITY DEFINER (como is_supervisor_or_above), para
--    não depender da RLS de user_roles nem recursar quando usada dentro das policies de user_roles.
--  - is_admin() continua INVOKER e delega para is_admin(auth.uid()).
--  - As 3 policies "guarded" de user_roles passam a exigir is_admin de quem chama para gravar, alterar ou remover
--    papel não-dev (antes: EXISTS em user_roles com dev/supervisor/admin e is_admin_or_above). Papel 'dev' continua
--    só por dev. Efeito colateral medido no teste: o EXISTS direto em user_roles dentro da policy de user_roles
--    dava "infinite recursion detected in policy" (42P17) em TODO INSERT/UPDATE de authenticated, inclusive de
--    admin e dev; com a função SECURITY DEFINER no lugar do EXISTS, a troca de papel pela tela
--    (src/components/admin/users/useUserManagement.ts, UPDATE direto) volta a funcionar para admin/dev.
--    manager (0 pessoas hoje) passa a poder gravar papel não-dev, como já podia pela USING de is_admin_or_above.
--
-- Poderes próprios do supervisor que continuam (não passam por is_admin nem pelas policies acima):
--  is_supervisor_or_above, is_admin_or_above, is_coord_or_above, can_manage_quotes, can_view_all_sales,
--  can_view_telemetry, can_view_connections, can_manage_connections (orçamentos, vendas da equipe, descontos,
--  telemetria e conexões). Nenhuma tela de supervisor depende de is_admin: as que dependem estão em AdminRoute
--  com papel 'admin' na matriz src/lib/rbac/route-matrix.ts.
--
-- Teste: Postgres 16 descartável, antes e depois, com dev, admin, supervisor e vendedor; migration aplicada 2 vezes.

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('dev', 'admin', 'manager')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT public.is_admin(auth.uid());
$function$;

-- Helper de RLS: authenticated e service_role executam; anon e PUBLIC não (mesma ACL de hoje).
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

DROP POLICY IF EXISTS user_roles_insert_guarded ON public.user_roles;
CREATE POLICY user_roles_insert_guarded
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE is_admin((SELECT auth.uid()))
    END
  );

DROP POLICY IF EXISTS user_roles_update_guarded ON public.user_roles;
CREATE POLICY user_roles_update_guarded
  ON public.user_roles FOR UPDATE TO authenticated
  USING (is_admin((SELECT auth.uid())))
  WITH CHECK (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE is_admin((SELECT auth.uid()))
    END
  );

DROP POLICY IF EXISTS user_roles_delete_guarded ON public.user_roles;
CREATE POLICY user_roles_delete_guarded
  ON public.user_roles FOR DELETE TO authenticated
  USING (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE is_admin((SELECT auth.uid()))
    END
  );

-- Pós-checagem: falha a transação se supervisor continuar dentro de is_admin.
DO $chk$
BEGIN
  IF (SELECT prosrc FROM pg_proc WHERE oid = 'public.is_admin(uuid)'::regprocedure) ~ 'supervisor'
     OR (SELECT prosrc FROM pg_proc WHERE oid = 'public.is_admin()'::regprocedure) ~ 'supervisor' THEN
    RAISE EXCEPTION 'is_admin ainda aceita supervisor';
  END IF;
  IF has_function_privilege('anon', 'public.is_admin(uuid)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION 'is_admin(uuid) SECURITY DEFINER executável por anon';
  END IF;
END
$chk$;
