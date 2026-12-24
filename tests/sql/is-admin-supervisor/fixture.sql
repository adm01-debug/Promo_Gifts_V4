-- Fixture isolada (Postgres descartável). Sem dado, dump ou credencial de produção.
-- Funções e policies copiadas de produção (doufsxqlfjyuvxuezpln) em 13/12/2026, somente leitura:
-- pg_get_functiondef de has_role, is_dev, is_admin_strict, is_supervisor_or_above, is_admin_or_above,
-- is_admin(), is_admin(uuid); pg_policies de public.user_roles e public.system_settings.
-- A migration NÃO é copiada aqui: run.sh aplica o arquivo real de supabase/migrations/.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

-- Como no Supabase: o dono (postgres) dá EXECUTE/ALL às três roles por padrão.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('role', current_setting('role', true));
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

CREATE TYPE public.app_role AS ENUM ('dev','supervisor','admin','manager','agente','coordenador','vendedor');
CREATE TYPE public.org_role AS ENUM ('owner','admin','member');

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid,
  PRIMARY KEY (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role public.org_role NOT NULL DEFAULT 'member'
);
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  description text
);
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_dev(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT public.has_role(_user_id, 'dev'::public.app_role);
$function$;

CREATE OR REPLACE FUNCTION public.is_admin_strict(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT public.is_dev(_user_id);
$function$;

CREATE OR REPLACE FUNCTION public.is_supervisor_or_above(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id 
      AND role IN ('dev','supervisor','admin','manager')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_admin_or_above(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF _user_id IS DISTINCT FROM auth.uid()
     AND NOT public.has_role(auth.uid(), 'dev'::app_role) THEN
    RAISE EXCEPTION 'forbidden: cannot query role of another user'
      USING ERRCODE = '42501';
  END IF;
  RETURN public.is_supervisor_or_above(_user_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT public.is_supervisor_or_above(auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT public.is_supervisor_or_above(_user_id);
$function$;

-- ACL viva: is_admin*/is_supervisor_or_above/is_admin_or_above sem anon; has_role/is_dev com anon.
REVOKE EXECUTE ON FUNCTION public.is_admin(), public.is_admin(uuid), public.is_supervisor_or_above(uuid),
  public.is_admin_or_above(uuid), public.is_admin_strict(uuid) FROM PUBLIC, anon;

-- Policies vivas (pg_policies, 13/12/2026).
CREATE POLICY "Admins can update settings" ON public.system_settings AS PERMISSIVE FOR UPDATE TO authenticated USING (((auth.jwt() ->> 'role'::text) = 'admin'::text));
CREATE POLICY "Everyone can view settings" ON public.system_settings AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY system_settings_admin_delete ON public.system_settings AS PERMISSIVE FOR DELETE TO authenticated USING (is_admin(( SELECT auth.uid() AS uid)));
CREATE POLICY system_settings_admin_insert ON public.system_settings AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (is_admin(( SELECT auth.uid() AS uid)));
CREATE POLICY system_settings_admin_update ON public.system_settings AS PERMISSIVE FOR UPDATE TO authenticated USING (is_admin(( SELECT auth.uid() AS uid))) WITH CHECK (is_admin(( SELECT auth.uid() AS uid)));
CREATE POLICY system_settings_anon_select ON public.system_settings AS PERMISSIVE FOR SELECT TO anon USING ((key = 'maintenance_mode'::text));
CREATE POLICY system_settings_authenticated_select ON public.system_settings AS PERMISSIVE FOR SELECT TO authenticated USING (((key = 'maintenance_mode'::text) OR is_admin(( SELECT auth.uid() AS uid))));
CREATE POLICY user_roles_admin_manage_v4 ON public.user_roles AS PERMISSIVE FOR ALL TO authenticated USING ((is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id))))))) WITH CHECK ((is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id)))))));
CREATE POLICY user_roles_delete_admin_v2 ON public.user_roles AS PERMISSIVE FOR DELETE TO authenticated USING ((is_admin_strict(auth.uid()) OR is_dev(auth.uid())));
CREATE POLICY user_roles_delete_guarded ON public.user_roles AS PERMISSIVE FOR DELETE TO authenticated USING (
CASE
    WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))
    ELSE is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))
END);
CREATE POLICY user_roles_insert_admin_v2 ON public.user_roles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((is_admin_strict(auth.uid()) OR is_dev(auth.uid())));
CREATE POLICY user_roles_insert_guarded ON public.user_roles AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (
CASE
    WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))
    ELSE (EXISTS ( SELECT 1
       FROM user_roles ur
      WHERE ((ur.user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (ur.role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role])))))
END);
CREATE POLICY user_roles_org_admin_manage_v2 ON public.user_roles AS PERMISSIVE FOR ALL TO authenticated USING ((is_dev(auth.uid()) OR (is_admin_strict(auth.uid()) AND (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id)))))));
CREATE POLICY user_roles_select_v2 ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY user_roles_self_read ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY user_roles_self_read_v4 ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY user_roles_supervisor_read_v2 ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING ((is_supervisor_or_above(auth.uid()) AND (is_dev(auth.uid()) OR (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id)))))));
CREATE POLICY user_roles_supervisor_read_v4 ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING ((is_supervisor_or_above(auth.uid()) AND (is_dev(auth.uid()) OR (EXISTS ( SELECT 1
   FROM (organization_members om_me
     JOIN organization_members om_target ON ((om_me.organization_id = om_target.organization_id)))
  WHERE ((om_me.user_id = auth.uid()) AND (om_target.user_id = user_roles.user_id)))))));
CREATE POLICY user_roles_update_admin_v2 ON public.user_roles AS PERMISSIVE FOR UPDATE TO authenticated USING ((is_admin_strict(auth.uid()) OR is_dev(auth.uid())));
CREATE POLICY user_roles_update_guarded ON public.user_roles AS PERMISSIVE FOR UPDATE TO authenticated USING (is_admin_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))) WITH CHECK (
CASE
    WHEN (role = 'dev'::app_role) THEN is_dev(( SELECT ( SELECT auth.uid() AS uid) AS uid))
    ELSE (EXISTS ( SELECT 1
       FROM user_roles ur
      WHERE ((ur.user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) AND (ur.role = ANY (ARRAY['dev'::app_role, 'supervisor'::app_role, 'admin'::app_role])))))
END);

CREATE POLICY "Members view own org memberships" ON public.organization_members AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY org_members_admin_delete ON public.organization_members AS PERMISSIVE FOR DELETE TO public USING (is_admin(( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY org_members_admin_update ON public.organization_members AS PERMISSIVE FOR UPDATE TO public USING (is_admin(( SELECT ( SELECT auth.uid() AS uid) AS uid))) WITH CHECK (is_admin(( SELECT ( SELECT auth.uid() AS uid) AS uid)));

-- Usuários: dev, admin, supervisor, vendedor (um papel cada, como em produção), mesma organização.
INSERT INTO public.user_roles (user_id, role) VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'dev'),
  ('00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin'),
  ('00000000-0000-0000-0000-0000000000c1', 'supervisor'),
  ('00000000-0000-0000-0000-0000000000f1', 'vendedor'),
  ('00000000-0000-0000-0000-0000000000f2', 'vendedor');
INSERT INTO public.organization_members (organization_id, user_id)
SELECT '00000000-0000-0000-0000-00000000aaaa', user_id FROM public.user_roles;
INSERT INTO public.system_settings (key, value) VALUES
  ('maintenance_mode', 'false'), ('smtp_host', '"x"');
