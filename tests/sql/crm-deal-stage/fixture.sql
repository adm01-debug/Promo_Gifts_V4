-- Espelho minimo do schema real que a migration 20261221120000 toca.
-- Cria so o que ela referencia: auth.uid(), helpers de papel, quotes e quote_items.

CREATE SCHEMA IF NOT EXISTS auth;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, role text);
CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number text,
  client_id uuid,
  contact_id uuid,
  client_name text,
  client_company text,
  client_email text,
  client_phone text,
  created_by uuid,
  seller_id uuid,
  assigned_to uuid,
  organization_id uuid,
  status text NOT NULL DEFAULT 'draft',
  total numeric(14,2) DEFAULT 0,
  bitrix_deal_id text,
  bitrix_quote_id text,
  synced_to_bitrix boolean DEFAULT false
);
CREATE TABLE public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  product_id uuid,
  product_sku text,
  product_name text NOT NULL,
  color_name text,
  quantity integer DEFAULT 1,
  unit_price numeric(14,2) DEFAULT 0,
  subtotal numeric(14,2) DEFAULT 0,
  bitrix_product_id text
);

CREATE OR REPLACE FUNCTION public.is_admin_or_above(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.role IN ('admin','super_admin'));
  $$;
CREATE OR REPLACE FUNCTION public.is_coord_or_above(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.role IN ('admin','super_admin','coord'));
  $$;
CREATE OR REPLACE FUNCTION public.is_supervisor_or_above(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.role IN ('admin','super_admin','coord','supervisor'));
  $$;

CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;

-- Fixtures: vendedor dono, vendedor intruso, admin; 2 orcamentos.
INSERT INTO public.profiles (id, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'vendedor'),
  ('22222222-2222-2222-2222-222222222222', 'vendedor'),
  ('33333333-3333-3333-3333-333333333333', 'admin');

INSERT INTO public.quotes (id, quote_number, client_id, client_name, client_company,
                           created_by, seller_id, status, total)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ORC-1001', gen_random_uuid(),
   'Maria Souza', 'Acme Brindes', '11111111-1111-1111-1111-111111111111',
   '11111111-1111-1111-1111-111111111111', 'pending', 1500.00),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'ORC-1002', gen_random_uuid(),
   'Joao Lima', NULL, '22222222-2222-2222-2222-222222222222',
   '22222222-2222-2222-2222-222222222222', 'draft', 300.00);

INSERT INTO public.quote_items (quote_id, product_name, product_sku, quantity, unit_price, subtotal)
VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Caneca branca', 'CAN-01', 10, 50.00, 500.00),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Camiseta azul', 'CAM-02', 20, 25.00, 500.00);
-- Em producao o papel authenticated le orcamentos/profiles; a policy de crm_deals
-- consulta public.quotes e as funcoes is_* leem profiles.
GRANT SELECT ON public.quotes, public.quote_items, public.profiles TO authenticated;
