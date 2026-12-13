-- Isolated PostgreSQL fixture only. No production data, dump or credentials.
--
-- Espelha o estado VIVO de public.custom_kits no projeto doufsxqlfjyuvxuezpln,
-- lido em 2026-12-01 só com SELECT (pg_policies, pg_get_functiondef,
-- information_schema.columns/role_table_grants, pg_trigger, pg_constraint, pg_proc.proacl).
-- Mudou a política ou uma função abaixo em produção? Atualize esta fixture junto
-- (README.md tem as queries de leitura).

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;

-- auth.uid() com a mesma resolução do Supabase (claim sub isolada ou JSON de claims).
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

-- Enum e tabela de papéis (colunas vivas de public.user_roles).
CREATE TYPE public.app_role AS ENUM ('dev','supervisor','admin','manager','agente','coordenador','vendedor');
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid
);

-- Funções: corpo copiado de pg_get_functiondef em produção.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_supervisor_or_above(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('dev','supervisor','admin','manager')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_coord_or_above(_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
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

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.updated_at = now();
  return new;
end$function$;

CREATE OR REPLACE FUNCTION public.fn_custom_kits_sync_user_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  -- created_by não existe mais no schema; preencher user_id do JWT se vazio
  IF NEW.user_id IS NULL THEN
    BEGIN
      NEW.user_id := auth.uid();
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
  RETURN NEW;
END $function$;

-- ACL viva (pg_proc.proacl): sem EXECUTE para PUBLIC.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_supervisor_or_above(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_coord_or_above(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_custom_kits_sync_user_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_supervisor_or_above(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_coord_or_above(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_custom_kits_sync_user_id() TO authenticated, service_role;

-- Tabela: colunas, defaults, constraints e triggers vivos.
CREATE TABLE public.custom_kits (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL DEFAULT '5db5aee1-064b-4ef4-9193-345dcd8274ea'::uuid,
  name text,
  total_price numeric DEFAULT 0,
  personalization_price numeric DEFAULT 0,
  kit_quantity integer DEFAULT 1,
  status text DEFAULT 'draft'::text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  user_id uuid,
  kit_type text,
  box_data jsonb,
  items_data jsonb DEFAULT '[]'::jsonb,
  personalization_data jsonb DEFAULT '{}'::jsonb,
  box_price numeric DEFAULT 0,
  items_price numeric DEFAULT 0,
  volume_usage_percent numeric DEFAULT 0,
  color text DEFAULT '#3B82F6'::text,
  icon text DEFAULT 'Package'::text,
  tag text,
  description text,
  is_favorite boolean NOT NULL DEFAULT false,
  is_pinned boolean NOT NULL DEFAULT false,
  last_used_at timestamptz,
  revision integer NOT NULL DEFAULT 0,
  CONSTRAINT custom_kits_pkey PRIMARY KEY (id),
  CONSTRAINT custom_kits_revision_non_negative CHECK ((revision >= 0)),
  CONSTRAINT custom_kits_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON public.custom_kits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_custom_kits_sync_user_id BEFORE INSERT OR UPDATE ON public.custom_kits FOR EACH ROW EXECUTE FUNCTION fn_custom_kits_sync_user_id();

-- RLS habilitada e não forçada (relrowsecurity=t, relforcerowsecurity=f).
ALTER TABLE public.custom_kits ENABLE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.custom_kits TO authenticated;

-- Políticas: predicados exatos de pg_policies (qual / with_check), todas TO authenticated.
CREATE POLICY ck_delete_own_or_coord ON public.custom_kits AS PERMISSIVE FOR DELETE TO authenticated
  USING (((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))));
CREATE POLICY ck_insert_self ON public.custom_kits AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY ck_select_own_or_coord ON public.custom_kits AS PERMISSIVE FOR SELECT TO authenticated
  USING (((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))));
CREATE POLICY ck_update_own_or_coord ON public.custom_kits AS PERMISSIVE FOR UPDATE TO authenticated
  USING (((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))))
  WITH CHECK (((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR is_coord_or_above(( SELECT ( SELECT auth.uid() AS uid) AS uid))));

-- Dados sintéticos: A e B vendedores, C supervisor (entra em is_supervisor_or_above),
-- D com papel 'coordenador' (NÃO entra na lista viva de is_supervisor_or_above).
INSERT INTO auth.users(id) VALUES
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d');
INSERT INTO public.user_roles(user_id, role) VALUES
  ('00000000-0000-0000-0000-00000000000a','vendedor'),
  ('00000000-0000-0000-0000-00000000000b','vendedor'),
  ('00000000-0000-0000-0000-00000000000c','supervisor'),
  ('00000000-0000-0000-0000-00000000000d','coordenador');
INSERT INTO public.custom_kits(id, user_id, name) VALUES
  ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000a','kit A'),
  ('10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000b','kit B'),
  ('10000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-00000000000d','kit D');


-- ---------------------------------------------------------------------------
-- Kit Maker colaboradores: espelho vivo de public.kit_collaborators e do
-- contrato das RPCs de persistencia (lido de producao em 2026-12-24, so SELECT).
-- ESTADO PRE-MIGRATION: as 4 policies de custom_kits acima NAO tem colaborador e
-- is_kit_collaborator ainda e SECURITY INVOKER. O runner aplica
-- supabase/migrations/20261224100000_kit_collaborator_access.sql sobre esta
-- fixture antes dos casos: e a migration real que esta sob teste.
CREATE TABLE public.kit_collaborators (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kit_id uuid NOT NULL,
  user_id uuid NOT NULL,
  permission text NOT NULL DEFAULT 'view'::text,
  invited_by uuid,
  invited_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kit_collaborators_pkey PRIMARY KEY (id),
  CONSTRAINT kit_collaborators_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.custom_kits(id) ON DELETE CASCADE,
  CONSTRAINT kit_collaborators_kit_id_user_id_key UNIQUE (kit_id, user_id),
  CONSTRAINT kit_collaborators_permission_check CHECK (permission = ANY (ARRAY['view'::text, 'edit'::text]))
);

ALTER TABLE public.kit_collaborators ENABLE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.kit_collaborators TO authenticated;

CREATE TABLE public.kit_save_requests (
  request_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kit_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kit_save_requests_pkey PRIMARY KEY (request_id),
  CONSTRAINT kit_save_requests_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.custom_kits(id) ON DELETE CASCADE,
  CONSTRAINT kit_save_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE public.kit_save_requests ENABLE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE, DELETE, REFERENCES, TRIGGER ON public.kit_save_requests TO authenticated;

CREATE POLICY kit_save_requests_insert_own ON public.kit_save_requests AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY kit_save_requests_select_own ON public.kit_save_requests AS PERMISSIVE FOR SELECT TO authenticated
  USING ((user_id = ( SELECT ( SELECT auth.uid() AS uid) AS uid)));

CREATE UNIQUE INDEX custom_kits_one_pinned_per_user_idx
  ON public.custom_kits (user_id)
  WHERE is_pinned;

CREATE OR REPLACE FUNCTION public.is_kit_owner(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.custom_kits WHERE id = _kit_id AND user_id = _user_id);
$function$;

CREATE OR REPLACE FUNCTION public.is_kit_collaborator(_kit_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.kit_collaborators WHERE kit_id = _kit_id AND user_id = _user_id);
$function$;

REVOKE ALL ON FUNCTION public.is_kit_owner(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_kit_collaborator(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_kit_owner(uuid, uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_kit_collaborator(uuid, uuid) TO anon, authenticated, service_role;

CREATE POLICY "Owner can invite collaborators" ON public.kit_collaborators AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (is_kit_owner(kit_id, ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY "Owner can remove collaborators" ON public.kit_collaborators AS PERMISSIVE FOR DELETE TO authenticated
  USING (is_kit_owner(kit_id, ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY "Owner can update collaborators" ON public.kit_collaborators AS PERMISSIVE FOR UPDATE TO authenticated
  USING (is_kit_owner(kit_id, ( SELECT ( SELECT auth.uid() AS uid) AS uid)));
CREATE POLICY "View collaborators if owner or self" ON public.kit_collaborators AS PERMISSIVE FOR SELECT TO authenticated
  USING ((is_kit_owner(kit_id, ( SELECT ( SELECT auth.uid() AS uid) AS uid)) OR (user_id = auth.uid())));

-- E colabora com permissao 'edit' no kit de A; F colabora com 'view'; G e alheio.
INSERT INTO auth.users(id) VALUES
  ('00000000-0000-0000-0000-00000000000e'),
  ('00000000-0000-0000-0000-00000000000f'),
  ('00000000-0000-0000-0000-000000000010');
INSERT INTO public.user_roles(user_id, role) VALUES
  ('00000000-0000-0000-0000-00000000000e','vendedor'),
  ('00000000-0000-0000-0000-00000000000f','vendedor'),
  ('00000000-0000-0000-0000-000000000010','vendedor');
INSERT INTO public.kit_collaborators(kit_id, user_id, permission, invited_by) VALUES
  ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000e','edit','00000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000f','view','00000000-0000-0000-0000-00000000000a');
