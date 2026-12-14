-- Rollback de 20261224230000_is_admin_sem_supervisor
-- Devolve os corpos e policies vivos em 13/12/2026. NÃO usar em condições normais: supervisor volta a passar
-- como administrador e a poder gravar o papel 'admin' em user_roles (inclusive para si mesmo).

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT public.is_supervisor_or_above(_user_id);
$function$;
ALTER FUNCTION public.is_admin(uuid) SECURITY INVOKER;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT public.is_supervisor_or_above(auth.uid());
$function$;

DROP POLICY IF EXISTS user_roles_insert_guarded ON public.user_roles;
CREATE POLICY user_roles_insert_guarded
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE (
        EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role IN ('dev', 'supervisor', 'admin')
        )
      )
    END
  );

DROP POLICY IF EXISTS user_roles_update_guarded ON public.user_roles;
CREATE POLICY user_roles_update_guarded
  ON public.user_roles FOR UPDATE TO authenticated
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE (
        EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = (SELECT auth.uid())
            AND ur.role IN ('dev', 'supervisor', 'admin')
        )
      )
    END
  );

DROP POLICY IF EXISTS user_roles_delete_guarded ON public.user_roles;
CREATE POLICY user_roles_delete_guarded
  ON public.user_roles FOR DELETE TO authenticated
  USING (
    CASE
      WHEN role = 'dev'::app_role
        THEN is_dev((SELECT auth.uid()))
      ELSE is_admin_or_above((SELECT auth.uid()))
    END
  );
