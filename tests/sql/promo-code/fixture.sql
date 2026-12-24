-- Isolated PostgreSQL fixture only. No production data, dump or credentials.
--
-- Esqueleto mínimo das tabelas EXISTENTES que a migration 20261219100000_r1_codigo_promo_fundacao
-- referencia (products, product_variants, color_variations, categories, material_groups, suppliers,
-- quote_items, order_items, magazines, magazine_items) e das funções de papel (is_admin).
-- Só as colunas que a migration toca ou referencia; os nomes e tipos vêm de
-- supabase/baseline/20261208120000_baseline_schema.sql (products.id uuid, product_variants.id uuid,
-- color_variations.organization_id uuid NOT NULL, magazine_status = draft|published|archived,
-- is_admin() = is_supervisor_or_above(auth.uid()) = papéis dev/supervisor/admin/manager).
-- A migration NÃO é copiada aqui: o runner aplica o arquivo real de supabase/migrations/.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

-- Como no Supabase: tabelas novas em public nascem com privilégio total para as três roles.
-- A migration precisa REVOGAR o excesso (é o que o teste prova).
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE SCHEMA extensions;
CREATE EXTENSION pg_trgm WITH SCHEMA extensions;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;

CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
CREATE FUNCTION public.is_supervisor_or_above(_user_id uuid DEFAULT auth.uid()) RETURNS boolean
  LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('dev','supervisor','admin','manager'));
$$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT public.is_supervisor_or_above(auth.uid());
$$;
CREATE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT public.is_supervisor_or_above(_user_id);
$$;

CREATE TABLE public.categories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
CREATE TABLE public.suppliers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
CREATE TABLE public.material_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name varchar(200) NOT NULL,
  slug varchar(200) NOT NULL
);
CREATE TABLE public.color_variations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  name varchar(100) NOT NULL,
  internal_code varchar(20),
  UNIQUE (organization_id, name)
);
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text NOT NULL,
  sku_promo text,
  supplier_reference text,
  category_id uuid NOT NULL REFERENCES public.categories (id),
  supplier_id uuid NOT NULL REFERENCES public.suppliers (id),
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products (id),
  sku text NOT NULL,
  color_id uuid REFERENCES public.color_variations (id)
);
CREATE TABLE public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL,
  product_id uuid,
  product_sku text
);
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid,
  product_id uuid,
  product_sku text
);
CREATE TYPE public.magazine_status AS ENUM ('draft', 'published', 'archived');
CREATE TABLE public.magazines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status public.magazine_status NOT NULL DEFAULT 'draft'
);
CREATE TABLE public.magazine_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  magazine_id uuid NOT NULL REFERENCES public.magazines (id),
  product_id uuid NOT NULL
);

-- Gatilho genérico de produção (sem lista de colunas): precisa seguir funcionando e não ser tocado.
CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
