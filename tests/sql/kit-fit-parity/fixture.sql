-- Superfície mínima de public.products / product_kit_components usada por
-- fn_check_item_fits. O teste roda a migration real do repositório depois desta
-- fixture, então qualquer coluna nova na função quebra aqui primeiro.
CREATE SCHEMA IF NOT EXISTS public;

CREATE TABLE public.products (
  id uuid PRIMARY KEY,
  product_type text,
  is_kit boolean DEFAULT false,
  length_cm numeric,
  width_cm numeric,
  height_cm numeric,
  diameter_cm numeric,
  internal_length_cm numeric,
  internal_width_cm numeric,
  internal_height_cm numeric
);

CREATE TABLE public.product_kit_components (
  kit_product_id uuid NOT NULL,
  quantity integer DEFAULT 1,
  is_packaging boolean DEFAULT false,
  shape_type text,
  length_mm numeric,
  width_mm numeric,
  height_mm numeric,
  diameter_mm numeric
);

INSERT INTO public.products (id, product_type, is_kit, internal_length_cm, internal_width_cm, internal_height_cm)
VALUES ('00000000-0000-0000-0000-0000000000b1', 'packaging', false, 20, 20, 20);

INSERT INTO public.products (id, product_type, is_kit, internal_length_cm, internal_width_cm, internal_height_cm)
VALUES ('00000000-0000-0000-0000-0000000000b2', 'packaging', false, NULL, NULL, NULL);

INSERT INTO public.products (id, product_type, is_kit, length_cm, width_cm, height_cm)
VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'product', false, 10, 10, 10),   -- 1.000 L
  ('00000000-0000-0000-0000-0000000000a2', 'product', false, 30, 2, 2),      -- 0.120 L, não cabe em nenhuma orientação
  ('00000000-0000-0000-0000-0000000000a3', 'product', false, 18, 18, 18),    -- 5.832 L
  ('00000000-0000-0000-0000-0000000000a4', 'product', false, 20, 20, 20);    -- 8.000 L (volume cheio)
