-- Fixture do harness de create_kit_quote_transactional.
-- Nao copia a funcao alvo: run-tests.py extrai o CREATE OR REPLACE real de
-- supabase/migrations/20261201060002_kit_quote_server_fit_weight_min_qty.sql.
-- Aqui ficam apenas as tabelas que ela toca e stubs das tres funcoes vizinhas.

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS harness;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    CREATE ROLE authenticator NOLOGIN;
  END IF;
END
$roles$;

-- auth.uid() controlado pelo harness.
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $fn$
  SELECT nullif(current_setting('harness.actor_id', true), '')::uuid
$fn$;

CREATE TABLE public.products (
  id uuid PRIMARY KEY,
  product_type text NOT NULL DEFAULT 'product',
  box_weight_kg numeric,
  weight_g integer,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id)
);

CREATE TABLE harness.min_qty (
  id uuid PRIMARY KEY,
  effective_min_quantity integer
);

CREATE VIEW public.vw_products_min_quantity
WITH (security_invoker = true) AS
  SELECT id, effective_min_quantity FROM harness.min_qty;

CREATE TABLE public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  total numeric(14,2) NOT NULL DEFAULT 0,
  tags jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  sort_order integer NOT NULL,
  product_id uuid,
  artwork_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  product_variant_id uuid
);

CREATE TABLE public.kit_quote_requests (
  request_id uuid NOT NULL,
  user_id uuid NOT NULL,
  quote_id uuid NOT NULL,
  payload_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, user_id)
);

-- ---------------------------------------------------------------------
-- Controles do harness
-- ---------------------------------------------------------------------
CREATE TABLE harness.server_state (
  id boolean PRIMARY KEY DEFAULT true,
  server_total numeric(14,2) NOT NULL DEFAULT 0,
  price_error text
);
INSERT INTO harness.server_state (id) VALUES (true);

CREATE TABLE harness.fits_script (
  product_id uuid PRIMARY KEY,
  fits boolean,
  product_volume numeric NOT NULL DEFAULT 1,
  packaging_volume numeric NOT NULL DEFAULT 10
);

-- ---------------------------------------------------------------------
-- Stubs das funcoes vizinhas
-- ---------------------------------------------------------------------

-- Grava o orcamento como o writer generico faz: total do navegador, sem
-- tocar em tags, artwork_urls nem variante.
CREATE OR REPLACE FUNCTION public.create_quote_transactional(_quote jsonb, _items jsonb)
RETURNS public.quotes
LANGUAGE plpgsql
AS $fn$
DECLARE
  _created public.quotes;
  _item jsonb;
BEGIN
  INSERT INTO public.quotes (total, tags)
  VALUES (coalesce(nullif(_quote->>'total','')::numeric, 0), NULL)
  RETURNING * INTO _created;

  FOR _item IN SELECT value FROM jsonb_array_elements(_items) LOOP
    INSERT INTO public.quote_items (quote_id, sort_order, product_id, artwork_urls, product_variant_id)
    VALUES (
      _created.id,
      coalesce(nullif(_item->>'sort_order','')::integer, 0),
      nullif(_item->>'product_id','')::uuid,
      '[]'::jsonb,
      NULL
    );
  END LOOP;

  RETURN _created;
END
$fn$;

CREATE OR REPLACE FUNCTION public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)
RETURNS numeric
LANGUAGE plpgsql
AS $fn$
DECLARE
  _state harness.server_state;
BEGIN
  SELECT * INTO _state FROM harness.server_state WHERE id = true;
  IF _state.price_error IS NOT NULL THEN
    RAISE EXCEPTION '%', _state.price_error USING ERRCODE = 'P0001';
  END IF;
  RETURN _state.server_total;
END
$fn$;

CREATE OR REPLACE FUNCTION public.fn_check_item_fits(p_box_id uuid, p_product_id uuid, p_used_liters numeric)
RETURNS TABLE (fits boolean, packaging_volume numeric, product_volume numeric, used_volume numeric, available_volume numeric, percentage_used numeric)
LANGUAGE plpgsql
AS $fn$
DECLARE
  _row harness.fits_script;
BEGIN
  SELECT * INTO _row FROM harness.fits_script WHERE product_id = p_product_id;
  IF NOT FOUND THEN
    _row.fits := true;
    _row.product_volume := 1;
    _row.packaging_volume := 10;
  END IF;
  fits := _row.fits;
  packaging_volume := _row.packaging_volume;
  product_volume := _row.product_volume;
  used_volume := p_used_liters;
  available_volume := _row.packaging_volume - p_used_liters;
  percentage_used := CASE WHEN _row.packaging_volume > 0
    THEN round((p_used_liters / _row.packaging_volume) * 100, 2) ELSE NULL END;
  RETURN NEXT;
END
$fn$;
