-- Fixture local minima do de-para de categoria (etapas 5, 5c e 5d). NAO e bootstrap de producao:
-- so as colunas que fn_promote_padronizacao, fn_depara_categoria, fn_depara_codigos e o painel de
-- cobertura leem/gravam, com os nomes e tipos medidos na copia do banco (backup de 02/12/2026).
-- Os fornecedores usam os ids reais (So Marcas, XBZ, Asia Import, Spot | Stricker) para que as migrations
-- 20261208210000 e 20261208230000 rodem de verdade os seus cadastros (campos de categoria, codigos
-- ignorados) sobre esta fixture.
CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE service_role NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER
AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA public, auth TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon, service_role;

-- admin de teste: 0a000000-...-0001; qualquer outro uid nao e admin
CREATE FUNCTION public.is_admin_or_above(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT _user_id = '0a000000-0000-4000-8000-000000000001'::uuid $$;
GRANT EXECUTE ON FUNCTION public.is_admin_or_above(uuid) TO authenticated;

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY, name text NOT NULL, organization_id uuid
);
CREATE TABLE public.categories (
  id uuid PRIMARY KEY, name text NOT NULL, parent_id uuid REFERENCES public.categories(id),
  level integer, is_active boolean NOT NULL DEFAULT true, full_path_readable text,
  min_order_quantity integer
);
CREATE TABLE public.supplier_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid REFERENCES public.suppliers(id),
  supplier_code text NOT NULL, supplier_name text NOT NULL, parent_code text,
  level integer DEFAULT 0, raw_data jsonb, created_at timestamptz DEFAULT now(),
  CONSTRAINT supplier_categories_supplier_id_supplier_code_key UNIQUE (supplier_id, supplier_code)
);
CREATE TABLE public.supplier_category_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_category_id uuid NOT NULL REFERENCES public.supplier_categories(id),
  category_id uuid NOT NULL REFERENCES public.categories(id),
  confidence numeric(3,2) DEFAULT 1.00, created_at timestamptz DEFAULT now(),
  UNIQUE (supplier_category_id, category_id)
);
CREATE TABLE public.supplier_field_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id),
  source_field varchar(100) NOT NULL, source_path varchar(255),
  target_table varchar(50) NOT NULL, target_field varchar(100) NOT NULL,
  transform_type varchar(50) NOT NULL DEFAULT 'direct', transform_config jsonb,
  is_active boolean DEFAULT true, priority integer DEFAULT 100,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  CONSTRAINT uq_field_mapping UNIQUE (supplier_id, source_field, target_table, target_field)
);
CREATE TABLE public.supplier_products_raw (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id),
  supplier_reference varchar(50) NOT NULL, raw_data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid, supplier_id uuid REFERENCES public.suppliers(id), supplier_reference text,
  sku text, name text, is_active boolean NOT NULL DEFAULT true, product_type text,
  category_id uuid REFERENCES public.categories(id), locked_fields text[] DEFAULT '{}',
  description text, short_description text, cost_price numeric, suggested_price numeric,
  stock_quantity integer, min_quantity integer, primary_image_url text, images jsonb,
  ncm_code text, weight_g integer, height_cm numeric, width_cm numeric, length_cm numeric,
  circumference_cm numeric, diameter_cm numeric, dimensions_display text,
  box_length_cm numeric, box_width_cm numeric, box_height_cm numeric, box_weight_kg numeric,
  box_volume_cm3 numeric, box_quantity integer, box_inner_quantity integer, brand text,
  packing_type text, repacking_type text, capacities text, capacity_ml integer, ipi_rate numeric,
  engraving_type text, colors jsonb, combined_sizes text, box_image text, is_textil boolean,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE TABLE public.produtos_padronizacao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_id uuid REFERENCES public.supplier_products_raw(id), supplier_id uuid NOT NULL,
  supplier_reference text NOT NULL, product_id uuid, name text, description text,
  short_description text, cost_price numeric, suggested_price numeric, stock_quantity integer,
  primary_image_url text, images jsonb, ncm_code text, weight_g integer, height_cm numeric,
  width_cm numeric, length_cm numeric, dimensions_display text, box_length_cm numeric,
  box_width_cm numeric, box_height_cm numeric, box_weight_kg numeric, box_volume_cm3 numeric,
  box_quantity integer, box_inner_quantity integer, brand text, packing_type text,
  repacking_type text, capacities text, capacity_ml integer, min_quantity integer,
  ipi_rate numeric, engraving_type text, colors jsonb, status text NOT NULL DEFAULT 'pending',
  combined_sizes text, box_image text, is_textil boolean, circumference_cm numeric,
  diameter_cm numeric(10,2), supplier_categories jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, supplier_reference)
);
CREATE TABLE public.product_physical (
  product_id uuid PRIMARY KEY, weight_g integer, height_cm numeric, width_cm numeric,
  length_cm numeric, diameter_cm numeric, circumference_cm numeric, capacity_ml integer,
  updated_at timestamptz DEFAULT now()
);
CREATE FUNCTION public.fn_display_product_name(p text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT p $$;
-- sem classificador por nome nesta fixture: o produto novo sem de-para fica em "Outros"
CREATE FUNCTION public.fn_promote_category_fallback(p_name text) RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;

-- Leitura como em producao (medido na copia): SELECT de tabela para authenticated; suppliers so id e name.
GRANT SELECT ON public.categories, public.supplier_categories, public.supplier_category_mappings,
  public.supplier_field_mappings, public.supplier_products_raw, public.products,
  public.produtos_padronizacao TO authenticated;
GRANT SELECT (id, name) ON public.suppliers TO authenticated;

INSERT INTO public.suppliers (id, name) VALUES
  ('841cd690-210a-422a-908c-7676828db272', 'Só Marcas'),
  ('d6718a29-e954-4c1b-bd84-03ea24884900', 'XBZ Brindes'),
  ('d2734e23-d633-4819-bb15-e51aa44e2118', 'Asia Import'),
  ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', 'Spot | Stricker'),
  ('e0000000-0000-4000-8000-000000000001', 'Fornecedor com campo quebrado');

-- Arvore: 01 PAPELARIA (mae) > 02 CANETAS (final) | 03 CADERNETAS... (mae) > 04 CADERNOS (final);
-- 05 BAR | COZINHA (mae) > 06 CANECAS (final) | 08 TACAS (inativa); 07 TECNOLOGIA (raiz final);
-- c0000000 Outros (marcador de "sem categoria" da importacao).
INSERT INTO public.categories (id, name, parent_id, level, is_active, full_path_readable) VALUES
  ('c0000000-0000-0000-0000-000000000000', 'Outros', NULL, 1, true, 'OUTROS'),
  ('ca000000-0000-4000-8000-000000000001', 'PAPELARIA | ESCRITÓRIO', NULL, 1, true, 'PAPELARIA | ESCRITÓRIO'),
  ('ca000000-0000-4000-8000-000000000005', 'BAR | COZINHA', NULL, 1, true, 'BAR | COZINHA'),
  ('ca000000-0000-4000-8000-000000000007', 'TECNOLOGIA | ELETRÔNICOS', NULL, 1, true, 'TECNOLOGIA | ELETRÔNICOS');
INSERT INTO public.categories (id, name, parent_id, level, is_active, full_path_readable) VALUES
  ('ca000000-0000-4000-8000-000000000002', 'CANETAS', 'ca000000-0000-4000-8000-000000000001', 2, true, 'PAPELARIA | ESCRITÓRIO > CANETAS'),
  ('ca000000-0000-4000-8000-000000000003', 'CADERNETAS | CADERNOS | BLOCOS', 'ca000000-0000-4000-8000-000000000001', 2, true, 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS'),
  ('ca000000-0000-4000-8000-000000000006', 'CANECAS', 'ca000000-0000-4000-8000-000000000005', 2, true, 'BAR | COZINHA > CANECAS'),
  ('ca000000-0000-4000-8000-000000000008', 'TAÇAS', 'ca000000-0000-4000-8000-000000000005', 2, false, 'BAR | COZINHA > TAÇAS');
INSERT INTO public.categories (id, name, parent_id, level, is_active, full_path_readable) VALUES
  ('ca000000-0000-4000-8000-000000000004', 'CADERNOS', 'ca000000-0000-4000-8000-000000000003', 3, true, 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > CADERNOS');

-- Campo de categoria da So Marcas como em producao (a 20261208230000 cadastra o dos outros tres).
INSERT INTO public.supplier_field_mappings (supplier_id, source_field, target_table, target_field, transform_type, priority)
VALUES ('841cd690-210a-422a-908c-7676828db272', 'matriz_de_categorias', 'product_categories', 'categories', 'split_pipe', 23);
-- Fornecedor de teste com campo "concat" mal configurado: faz a leitura dos codigos dar erro.
INSERT INTO public.supplier_field_mappings (supplier_id, source_field, target_table, target_field, transform_type, transform_config, priority)
VALUES ('e0000000-0000-4000-8000-000000000001', 'X', 'product_categories', 'categories', 'concat', '{"campos": 5}', 23);

-- De-para antes das migrations. So Marcas: 'Lançamentos' (vitrine) apontava para a folha mais funda;
-- a 20261208210000 marca para ignorar. Asia '120' (vitrine) idem pela 20261208230000.
INSERT INTO public.supplier_categories (id, supplier_id, supplier_code, supplier_name) VALUES
  ('5c000000-0000-4000-8000-000000000001', '841cd690-210a-422a-908c-7676828db272', 'Lançamentos', 'Lançamentos'),
  ('5c000000-0000-4000-8000-000000000002', 'd2734e23-d633-4819-bb15-e51aa44e2118', '120', 'Canetas'),
  ('5c000000-0000-4000-8000-000000000003', 'd2734e23-d633-4819-bb15-e51aa44e2118', '500', 'Canetas plásticas'),
  ('5c000000-0000-4000-8000-000000000004', 'd2734e23-d633-4819-bb15-e51aa44e2118', '600', 'Sem destino'),
  ('5c000000-0000-4000-8000-000000000005', 'd2734e23-d633-4819-bb15-e51aa44e2118', '610', 'Destino inativo'),
  ('5c000000-0000-4000-8000-000000000006', 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', '77', 'Escritório'),
  ('5c000000-0000-4000-8000-000000000007', 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', '77_7701', 'Canetas'),
  ('5c000000-0000-4000-8000-000000000008', 'd6718a29-e954-4c1b-bd84-03ea24884900', '/brindes/Cadernos', 'Cadernos'),
  ('5c000000-0000-4000-8000-000000000009', 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', '78', 'Canecas'),
  ('5c000000-0000-4000-8000-000000000010', 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', '78_7801', 'Canetas');
INSERT INTO public.supplier_category_mappings (supplier_category_id, category_id) VALUES
  ('5c000000-0000-4000-8000-000000000001', 'ca000000-0000-4000-8000-000000000004'),
  ('5c000000-0000-4000-8000-000000000002', 'ca000000-0000-4000-8000-000000000004'),
  ('5c000000-0000-4000-8000-000000000003', 'ca000000-0000-4000-8000-000000000002'),
  ('5c000000-0000-4000-8000-000000000005', 'ca000000-0000-4000-8000-000000000008'),
  ('5c000000-0000-4000-8000-000000000006', 'ca000000-0000-4000-8000-000000000001'),
  ('5c000000-0000-4000-8000-000000000007', 'ca000000-0000-4000-8000-000000000002'),
  ('5c000000-0000-4000-8000-000000000008', 'ca000000-0000-4000-8000-000000000004'),
  -- empate de nivel na Spot: TypeCode e TypeCode_SubTypeCode em folhas de nivel 2
  ('5c000000-0000-4000-8000-000000000009', 'ca000000-0000-4000-8000-000000000006'),
  ('5c000000-0000-4000-8000-000000000010', 'ca000000-0000-4000-8000-000000000002');

-- Uma carga do pipeline: raw + padronizacao 'standardized' (+ produto existente, se pedido) e promocao.
-- Devolve a categoria final do produto (texto) ou 'falhou:<retorno>'.
CREATE FUNCTION public.test_promote(
  p_supplier uuid, p_raw jsonb, p_pad_cats jsonb DEFAULT NULL,
  p_existing boolean DEFAULT false, p_existing_cat uuid DEFAULT NULL, p_locked text[] DEFAULT '{}'
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_raw uuid := gen_random_uuid();
  v_pad uuid := gen_random_uuid();
  v_ref text := 'REF-' || substr(md5(random()::text), 1, 10);
  r jsonb;
  v_cat uuid;
BEGIN
  INSERT INTO public.supplier_products_raw (id, supplier_id, supplier_reference, raw_data)
  VALUES (v_raw, p_supplier, v_ref, p_raw);
  IF p_existing THEN
    INSERT INTO public.products (supplier_id, supplier_reference, sku, name, category_id, locked_fields)
    VALUES (p_supplier, v_ref, v_ref, 'Produto existente', p_existing_cat, p_locked);
  END IF;
  INSERT INTO public.produtos_padronizacao (id, raw_id, supplier_id, supplier_reference, name, status, supplier_categories)
  VALUES (v_pad, v_raw, p_supplier, v_ref, 'Produto da carga', 'standardized', p_pad_cats);
  r := public.fn_promote_padronizacao(v_pad);
  IF NOT COALESCE((r ->> 'success')::boolean, false) THEN
    RETURN 'falhou:' || r::text;
  END IF;
  SELECT category_id INTO v_cat FROM public.products WHERE id = (r ->> 'product_id')::uuid;
  RETURN COALESCE(v_cat::text, 'null');
END $$;
