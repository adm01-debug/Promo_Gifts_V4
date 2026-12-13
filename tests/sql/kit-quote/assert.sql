-- Casos do harness de create_kit_quote_transactional.
-- Cada RAISE NOTICE 'PASS caso_N' e lido por run-tests.py.

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------
-- Massa
-- ---------------------------------------------------------------------
INSERT INTO public.products (id, product_type, box_weight_kg, weight_g) VALUES
  ('00000000-0000-0000-0000-0000000000b1', 'packaging', 5, 200),
  ('00000000-0000-0000-0000-0000000000a1', 'product', NULL, 100),
  ('00000000-0000-0000-0000-0000000000a2', 'product', NULL, 3000),
  ('00000000-0000-0000-0000-0000000000a3', 'product', NULL, 100),
  ('00000000-0000-0000-0000-0000000000a4', 'product', NULL, 100);

INSERT INTO harness.min_qty (id, effective_min_quantity) VALUES
  ('00000000-0000-0000-0000-0000000000a3', 10);

INSERT INTO public.product_variants (id, product_id) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a2');

CREATE TABLE harness.result (
  label text PRIMARY KEY,
  payload jsonb,
  attempts integer NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION harness.quote_count() RETURNS bigint
LANGUAGE sql AS $fn$ SELECT count(*) FROM public.quotes $fn$;

CREATE OR REPLACE FUNCTION harness.request_count() RETURNS bigint
LANGUAGE sql AS $fn$ SELECT count(*) FROM public.kit_quote_requests $fn$;

CREATE OR REPLACE FUNCTION harness.item_ok(p_product uuid, p_qty integer, p_sort integer, p_extra jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'product_id', p_product,
    'product_name', 'Item ' || p_sort,
    'quantity', p_qty,
    'sort_order', p_sort
  ) || p_extra
$fn$;

-- Caixa com 2 kits + um item qualquer.
CREATE OR REPLACE FUNCTION harness.payload(p_item uuid, p_qty integer, p_extra jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE sql AS $fn$
  SELECT jsonb_build_array(
    jsonb_build_object(
      'product_id', '00000000-0000-0000-0000-0000000000b1',
      'product_name', 'Caixa',
      'quantity', 2,
      'sort_order', 0
    ),
    harness.item_ok(p_item, p_qty, 1, p_extra)
  )
$fn$;

CREATE OR REPLACE FUNCTION harness.quote_payload(p_total numeric, p_tags jsonb DEFAULT NULL::jsonb)
RETURNS jsonb
LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('total', p_total, 'notes', 'harness')
         || CASE WHEN p_tags IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('tags', p_tags) END
$fn$;

CREATE OR REPLACE FUNCTION harness.expect_error(p_sql text, p_state text, p_label text)
RETURNS void
LANGUAGE plpgsql AS $fn$
DECLARE
  _state text;
  _message text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS _state = RETURNED_SQLSTATE, _message = MESSAGE_TEXT;
    IF _state <> p_state THEN
      RAISE EXCEPTION 'FAIL %: esperava SQLSTATE %, veio % (%)', p_label, p_state, _state, _message;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: esperava erro % e a chamada passou', p_label, p_state;
END
$fn$;

-- Trava de "nada gravado": contagens antes e depois.
CREATE OR REPLACE FUNCTION harness.expect_error_without_writes(p_sql text, p_state text, p_label text)
RETURNS void
LANGUAGE plpgsql AS $fn$
DECLARE
  _quotes_before bigint := harness.quote_count();
  _requests_before bigint := harness.request_count();
  _quotes_after bigint;
  _requests_after bigint;
BEGIN
  PERFORM harness.expect_error(p_sql, p_state, p_label);
  _quotes_after := harness.quote_count();
  _requests_after := harness.request_count();
  IF _quotes_after <> _quotes_before OR _requests_after <> _requests_before THEN
    RAISE EXCEPTION 'FAIL %: escrita parcial (quotes % -> %, requests % -> %)',
      p_label, _quotes_before, _quotes_after, _requests_before, _requests_after;
  END IF;
END
$fn$;

-- Chama a funcao alvo guardando o resultado em harness.result.
CREATE OR REPLACE FUNCTION harness.call(p_label text, p_request uuid, p_quote jsonb, p_items jsonb)
RETURNS void
LANGUAGE plpgsql AS $fn$
DECLARE
  _result public.quotes;
BEGIN
  SELECT * INTO _result
  FROM public.create_kit_quote_transactional(p_request, p_quote, p_items);
  INSERT INTO harness.result (label, payload, attempts)
  VALUES (p_label, to_jsonb(_result), 1)
  ON CONFLICT (label) DO UPDATE
    SET payload = EXCLUDED.payload,
        attempts = harness.result.attempts + 1;
END
$fn$;

-- ---------------------------------------------------------------------
-- Caso 1: sem sessao
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '', true);
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000101'::uuid,
      '{"total": 10}'::jsonb,
      '[]'::jsonb)
  $sql$, '28000', 'caso_1');
  RAISE NOTICE 'PASS caso_1 sem sessao recusa com 28000';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 2: request id nulo
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      NULL::uuid,
      '{"total": 10}'::jsonb,
      '[]'::jsonb)
  $sql$, '22023', 'caso_2');
  RAISE NOTICE 'PASS caso_2 request id nulo recusa com 22023';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 3: payload invalido
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000102'::uuid,
      '[]'::jsonb,
      '[]'::jsonb)
  $sql$, '22023', 'caso_3');
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000103'::uuid,
      '{"total": 10}'::jsonb,
      '{}'::jsonb)
  $sql$, '22023', 'caso_3b');
  RAISE NOTICE 'PASS caso_3 payload que nao e object/array recusa com 22023';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 4: tags que nao e object
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000104'::uuid,
      '{"total": 10, "tags": [1,2]}'::jsonb,
      '[]'::jsonb)
  $sql$, '22023', 'caso_4');
  RAISE NOTICE 'PASS caso_4 tags que nao e object recusa com 22023';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 5: preco diverge do catalogo -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  UPDATE harness.server_state SET price_error = 'Preco diverge do catalogo';
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000105'::uuid,
      harness.quote_payload(100),
      harness.payload('00000000-0000-0000-0000-0000000000a1', 4))
  $sql$, 'P0001', 'caso_5');
  UPDATE harness.server_state SET price_error = NULL;
  RAISE NOTICE 'PASS caso_5 preco divergente aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 6: pedido minimo -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000106'::uuid,
      harness.quote_payload(100),
      harness.payload('00000000-0000-0000-0000-0000000000a3', 4))
  $sql$, '23514', 'caso_6');
  RAISE NOTICE 'PASS caso_6 pedido abaixo do minimo aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 7: encaixe comprovadamente invalido -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  INSERT INTO harness.fits_script (product_id, fits, product_volume, packaging_volume)
  VALUES ('00000000-0000-0000-0000-0000000000a1', false, 1, 10)
  ON CONFLICT (product_id) DO UPDATE SET fits = EXCLUDED.fits;
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000107'::uuid,
      harness.quote_payload(100),
      harness.payload('00000000-0000-0000-0000-0000000000a1', 4))
  $sql$, 'P0001', 'caso_7');
  UPDATE harness.fits_script SET fits = true WHERE product_id = '00000000-0000-0000-0000-0000000000a1';
  RAISE NOTICE 'PASS caso_7 encaixe invalido aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 8: volume por kit estoura a caixa -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  INSERT INTO harness.fits_script (product_id, fits, product_volume, packaging_volume)
  VALUES ('00000000-0000-0000-0000-0000000000a4', true, 6, 10)
  ON CONFLICT (product_id) DO UPDATE SET product_volume = EXCLUDED.product_volume;
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000108'::uuid,
      harness.quote_payload(100),
      harness.payload('00000000-0000-0000-0000-0000000000a4', 4))
  $sql$, 'P0001', 'caso_8');
  DELETE FROM harness.fits_script WHERE product_id = '00000000-0000-0000-0000-0000000000a4';
  RAISE NOTICE 'PASS caso_8 volume acima da caixa aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 9: sobrepeso comprovado -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000109'::uuid,
      harness.quote_payload(100),
      harness.payload('00000000-0000-0000-0000-0000000000a2', 4))
  $sql$, 'P0001', 'caso_9');
  RAISE NOTICE 'PASS caso_9 sobrepeso aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 10: sucesso grava total do servidor, tags, arte e variante
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  UPDATE harness.server_state SET server_total = 42.50;
  PERFORM harness.call(
    'sucesso',
    '00000000-0000-0000-0000-000000000110'::uuid,
    harness.quote_payload(999.99, '{"kit":"executivo"}'::jsonb),
    harness.payload(
      '00000000-0000-0000-0000-0000000000a1',
      4,
      jsonb_build_object(
        'product_variant_id', '00000000-0000-0000-0000-0000000000c1',
        'artwork_urls', jsonb_build_array('https://cdn/arte.png', 'https://cdn/mockup.png')
      )
    )
  );

  IF (SELECT count(*) FROM harness.result WHERE label = 'sucesso') <> 1 THEN
    RAISE EXCEPTION 'FAIL caso_10: resultado nao registrado';
  END IF;

  IF (SELECT round((payload->>'total')::numeric, 2) FROM harness.result WHERE label = 'sucesso') <> 42.50 THEN
    RAISE EXCEPTION 'FAIL caso_10: total devolvido deveria ser o do servidor (42.50)';
  END IF;

  IF (SELECT round(total, 2) FROM public.quotes ORDER BY created_at DESC LIMIT 1) <> 42.50 THEN
    RAISE EXCEPTION 'FAIL caso_10: quotes.total deveria ser substituido por 42.50';
  END IF;

  IF (SELECT tags FROM public.quotes ORDER BY created_at DESC LIMIT 1) <> '{"kit":"executivo"}'::jsonb THEN
    RAISE EXCEPTION 'FAIL caso_10: tags do payload nao foram aplicadas';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.quote_items
    WHERE quote_id = (SELECT id FROM public.quotes ORDER BY created_at DESC LIMIT 1)
      AND product_id = '00000000-0000-0000-0000-0000000000a1'
      AND product_variant_id = '00000000-0000-0000-0000-0000000000c1'
      AND artwork_urls = '["https://cdn/arte.png","https://cdn/mockup.png"]'::jsonb
  ) THEN
    RAISE EXCEPTION 'FAIL caso_10: linhagem de arte/variante nao atualizada';
  END IF;

  IF harness.request_count() <> 1 THEN
    RAISE EXCEPTION 'FAIL caso_10: ledger de idempotencia deveria ter 1 linha';
  END IF;

  RAISE NOTICE 'PASS caso_10 sucesso grava total do servidor, tags, arte e variante';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 11: repeticao da mesma request id devolve o mesmo orcamento
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.call(
    'repeticao',
    '00000000-0000-0000-0000-000000000110'::uuid,
    harness.quote_payload(999.99, '{"kit":"executivo"}'::jsonb),
    harness.payload(
      '00000000-0000-0000-0000-0000000000a1',
      4,
      jsonb_build_object(
        'product_variant_id', '00000000-0000-0000-0000-0000000000c1',
        'artwork_urls', jsonb_build_array('https://cdn/arte.png', 'https://cdn/mockup.png')
      )
    )
  );

  IF harness.quote_count() <> 1 THEN
    RAISE EXCEPTION 'FAIL caso_11: repeticao criou orcamento novo (%)', harness.quote_count();
  END IF;

  IF harness.request_count() <> 1 THEN
    RAISE EXCEPTION 'FAIL caso_11: repeticao duplicou o ledger';
  END IF;

  IF (SELECT payload->>'id' FROM harness.result WHERE label = 'repeticao')
     IS DISTINCT FROM (SELECT payload->>'id' FROM harness.result WHERE label = 'sucesso') THEN
    RAISE EXCEPTION 'FAIL caso_11: repeticao devolveu outro orcamento';
  END IF;

  IF (SELECT attempts FROM harness.result WHERE label = 'repeticao') <> 1 THEN
    RAISE EXCEPTION 'FAIL caso_11: a chamada repetida deveria ter sido a primeira para este rotulo';
  END IF;

  RAISE NOTICE 'PASS caso_11 repeticao devolve o mesmo orcamento sem duplicar';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 12: mesma request id com payload diferente
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000110'::uuid,
      harness.quote_payload(1),
      harness.payload('00000000-0000-0000-0000-0000000000a1', 4))
  $sql$, '22023', 'caso_12');
  RAISE NOTICE 'PASS caso_12 mesma request id com payload diferente recusa com 22023';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 13: variante de outro produto -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000111'::uuid,
      harness.quote_payload(100),
      harness.payload(
        '00000000-0000-0000-0000-0000000000a1',
        4,
        jsonb_build_object('product_variant_id', '00000000-0000-0000-0000-0000000000c2')))
  $sql$, '23503', 'caso_13');
  RAISE NOTICE 'PASS caso_13 variante de outro produto aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 14: linhagem duplicada (dois itens com o mesmo sort_order e produto)
-- -> nada gravado
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000112'::uuid,
      harness.quote_payload(100),
      jsonb_build_array(
        jsonb_build_object(
          'product_id', '00000000-0000-0000-0000-0000000000b1',
          'product_name', 'Caixa',
          'quantity', 2,
          'sort_order', 0),
        harness.item_ok('00000000-0000-0000-0000-0000000000a1', 4, 0),
        harness.item_ok('00000000-0000-0000-0000-0000000000a1', 4, 0)))
  $sql$, '23505', 'caso_14');
  RAISE NOTICE 'PASS caso_14 linhagem sem correspondencia exata aborta sem escrita parcial';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 15: artwork_urls que nao e array
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  PERFORM set_config('harness.actor_id', '00000000-0000-0000-0000-0000000000f1', true);
  PERFORM harness.expect_error_without_writes($sql$
    SELECT public.create_kit_quote_transactional(
      '00000000-0000-0000-0000-000000000113'::uuid,
      harness.quote_payload(100),
      harness.payload(
        '00000000-0000-0000-0000-0000000000a1',
        4,
        jsonb_build_object('artwork_urls', 'https://cdn/arte.png')))
  $sql$, '22023', 'caso_15');
  RAISE NOTICE 'PASS caso_15 artwork_urls fora de array recusa com 22023';
END
$c$;

-- ---------------------------------------------------------------------
-- Caso 16: permissoes
-- ---------------------------------------------------------------------
DO $c$
BEGIN
  IF NOT has_function_privilege('authenticated', 'public.create_kit_quote_transactional(uuid,jsonb,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL caso_16: authenticated sem EXECUTE';
  END IF;
  IF has_function_privilege('anon', 'public.create_kit_quote_transactional(uuid,jsonb,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL caso_16: anon com EXECUTE';
  END IF;
  RAISE NOTICE 'PASS caso_16 authenticated executa e anon nao';
END
$c$;
