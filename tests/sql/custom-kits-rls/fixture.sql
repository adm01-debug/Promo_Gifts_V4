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
