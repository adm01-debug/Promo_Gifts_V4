-- E687: cancelar guarda o histórico; apagar é recusado. Dados fictícios; tudo desfeito no fim (ROLLBACK).
-- Banco descartável com a estrutura real: psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f <este arquivo>
\set ON_ERROR_STOP on
BEGIN;
-- a carga fictícia não dispara gatilhos; eles voltam antes dos casos
SET LOCAL session_replication_role = replica;
INSERT INTO auth.users (id, email) VALUES
  ('e6870000-0000-4000-8000-000000000001', 'dono@example.test'),
  ('e6870000-0000-4000-8000-000000000002', 'outro@example.test');
INSERT INTO public.profiles (user_id, email, role)
  SELECT id, email, 'seller' FROM auth.users WHERE email LIKE '%@example.test';
INSERT INTO public.organizations (id, name, slug) VALUES ('e6870000-0000-4000-8000-0000000000aa', 'Ensaio E687', 'ensaio-e687');
INSERT INTO public.user_organizations (organization_id, user_id)
  SELECT 'e6870000-0000-4000-8000-0000000000aa', id FROM auth.users WHERE email LIKE '%@example.test';
INSERT INTO public.quotes (id, quote_number, client_name, organization_id, seller_id, created_by, status)
  SELECT ('e6870000-0000-4000-8000-00000000010' || n)::uuid, 'E687-' || n, 'Cliente Fictício',
         'e6870000-0000-4000-8000-0000000000aa', 'e6870000-0000-4000-8000-000000000001',
         'e6870000-0000-4000-8000-000000000001', 'draft'
    FROM generate_series(1, 2) n; -- 1 = com 50 itens, 2 = sem itens
INSERT INTO public.quote_items (quote_id, product_name, quantity, unit_price, subtotal, color_name)
  SELECT 'e6870000-0000-4000-8000-000000000101', 'Item ' || n, 1, 1, 1, 'Azul' FROM generate_series(1, 50) n;
INSERT INTO public.quote_history (quote_id, user_id, action, description)
  VALUES ('e6870000-0000-4000-8000-000000000101', 'e6870000-0000-4000-8000-000000000001', 'created', 'criado');
SET LOCAL session_replication_role = origin;

CREATE TEMP TABLE antes AS SELECT
  (SELECT count(*) FROM public.quotes WHERE quote_number LIKE 'E687-%') orc,
  (SELECT count(*) FROM public.quote_items WHERE quote_id::text LIKE 'e6870000%') itens,
  (SELECT count(*) FROM public.quote_history WHERE quote_id::text LIKE 'e6870000%') hist;

CREATE FUNCTION pg_temp.espera(cmd text, estado text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE cmd;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> estado THEN RAISE EXCEPTION 'esperava %, veio % (%) em: %', estado, SQLSTATE, SQLERRM, cmd; END IF;
    RAISE NOTICE 'ok % (%) <= %', SQLSTATE, SQLERRM, cmd;
    RETURN;
  END;
  IF estado <> '00000' THEN RAISE EXCEPTION 'esperava %, não houve erro em: %', estado, cmd; END IF;
  RAISE NOTICE 'ok sem erro <= %', cmd;
END $$;

-- usuário sem acesso ao orçamento
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"e6870000-0000-4000-8000-000000000002","role":"authenticated"}';
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote('e6870000-0000-4000-8000-000000000101')$q$, 'P0002');

-- dono
SET LOCAL request.jwt.claims = '{"sub":"e6870000-0000-4000-8000-000000000001","role":"authenticated"}';
SELECT pg_temp.espera($q$DELETE FROM public.quotes WHERE id = 'e6870000-0000-4000-8000-000000000101'$q$, '42501');
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote(NULL)$q$, 'P0002');
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote('e6870000-0000-4000-8000-0000000009ff')$q$, 'P0002');
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote('e6870000-0000-4000-8000-000000000101')$q$, '00000');
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote('e6870000-0000-4000-8000-000000000102')$q$, '00000');
SELECT pg_temp.espera($q$SELECT public.soft_delete_quote('e6870000-0000-4000-8000-000000000101')$q$, '23514'); -- repetido

RESET ROLE;
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SELECT pg_temp.espera($q$DELETE FROM public.quotes WHERE id = 'e6870000-0000-4000-8000-000000000101'$q$, '42501');
RESET ROLE;

DO $$
DECLARE a record; orc int; itens int; hist int; canc int;
BEGIN
  SELECT * INTO a FROM antes;
  SELECT count(*), count(*) FILTER (WHERE status = 'cancelled') INTO orc, canc FROM public.quotes WHERE quote_number LIKE 'E687-%';
  SELECT count(*) INTO itens FROM public.quote_items WHERE quote_id::text LIKE 'e6870000%';
  SELECT count(*) INTO hist FROM public.quote_history WHERE quote_id::text LIKE 'e6870000%';
  RAISE NOTICE 'orçamentos % -> % (cancelados %), itens % -> %, histórico % -> %', a.orc, orc, canc, a.itens, itens, a.hist, hist;
  IF orc <> a.orc OR canc <> 2 OR itens <> a.itens OR hist < a.hist THEN RAISE EXCEPTION 'histórico não preservado'; END IF;
END $$;
ROLLBACK;
