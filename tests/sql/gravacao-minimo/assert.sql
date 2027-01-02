-- E223: orçamento pequeno cobra o faturamento mínimo da gravação.
--
-- Roda SÓ em banco descartável com a estrutura real (nunca em produção):
--   psql "$URL_ADMIN" -X -v ON_ERROR_STOP=1 -f tests/sql/gravacao-minimo/assert.sql
-- Tudo é desfeito no ROLLBACK do fim. Valores fictícios.
--
-- Piso = faturamento_minimo, quando preenchido (valor de venda); senão
-- custo_setup (x cores, se por cor) com o markup da tabela.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('e2230000-0000-4000-8000-000000000001', 'e223-vendedor@example.invalid');
INSERT INTO public.organizations (id, name, slug) VALUES
  ('e2230000-0000-4000-8000-000000000002', 'E223', 'e223');
INSERT INTO public.user_organizations (user_id, organization_id) VALUES
  ('e2230000-0000-4000-8000-000000000001', 'e2230000-0000-4000-8000-000000000002');
INSERT INTO public.categories (id, name, slug, organization_id) VALUES
  ('e2230000-0000-4000-8000-000000000003', 'E223', 'e223', 'e2230000-0000-4000-8000-000000000002');
INSERT INTO public.suppliers (id, name, code) VALUES
  ('e2230000-0000-4000-8000-000000000004', 'E223', 'E223');
INSERT INTO public.products (id, name, sku, sku_promo, category_id, supplier_id, sale_price, is_active)
VALUES ('e2230000-0000-4000-8000-000000000005', 'Produto E223', 'E223', 'E223',
        'e2230000-0000-4000-8000-000000000003', 'e2230000-0000-4000-8000-000000000004', 5, true);

-- Venda de 1,00 por peça (markup 0) deixa o calculado igual à quantidade.
INSERT INTO public.tabela_preco_gravacao_oficial
  (id, codigo_tabela, nome, custo_setup, markup_percent, preco_minimo_unitario, ativo)
VALUES ('e2230000-0000-4000-8000-000000000006', 'E223-PISO', 'E223 piso', 100, 0, 0, true);
INSERT INTO public.tabela_preco_gravacao_oficial_faixa
  (tabela_preco_gravacao_id, quantidade_minima, quantidade_maxima, preco_unitario)
VALUES ('e2230000-0000-4000-8000-000000000006', 1, 999, 1.00),
       ('e2230000-0000-4000-8000-000000000006', 1000, NULL, 0.01);
INSERT INTO public.print_area_techniques
  (id, tabela_preco_id, product_id, location_code, max_width, max_height, is_active)
VALUES ('e2230000-0000-4000-8000-000000000007', 'e2230000-0000-4000-8000-000000000006',
        'e2230000-0000-4000-8000-000000000005', 'L1', 10, 10, true);

CREATE FUNCTION pg_temp.cobrado(_qtd integer) RETURNS numeric LANGUAGE sql AS $$
  SELECT (public.fn_get_customization_price(
    'e2230000-0000-4000-8000-000000000007', _qtd)->>'total_cobrado')::numeric
$$;
CREATE FUNCTION pg_temp.confere(_caso text, _obtido numeric, _esperado numeric)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF _obtido IS DISTINCT FROM _esperado THEN
    RAISE EXCEPTION 'E223 falhou em "%": esperado %, obtido %', _caso, _esperado, _obtido;
  END IF;
  RETURN format('ok | %s | %s', _caso, _obtido);
END $$;

SELECT pg_temp.confere('abaixo: calculado 40, piso 100', pg_temp.cobrado(40), 100);
SELECT pg_temp.confere('acima: calculado 250', pg_temp.cobrado(250), 250);
SELECT pg_temp.confere('igual ao piso', pg_temp.cobrado(100), 100);
SELECT pg_temp.confere('centavos: calculado 99,99', pg_temp.cobrado(9999), 100);
SELECT pg_temp.confere('recalculo repetido não soma o piso', pg_temp.cobrado(40), 100);
SELECT pg_temp.confere('quantidade inválida é recusada',
  (public.fn_get_customization_price('e2230000-0000-4000-8000-000000000007', 0)->>'success')::boolean::int, 0);

UPDATE public.tabela_preco_gravacao_oficial SET markup_percent = 100 WHERE codigo_tabela = 'E223-PISO';
SELECT pg_temp.confere('piso leva o markup (setup 100 x 2)', pg_temp.cobrado(40), 200);
UPDATE public.tabela_preco_gravacao_oficial SET markup_percent = 0 WHERE codigo_tabela = 'E223-PISO';

UPDATE public.tabela_preco_gravacao_oficial SET faturamento_minimo = 300 WHERE codigo_tabela = 'E223-PISO';
SELECT pg_temp.confere('faturamento_minimo preenchido vale no lugar do setup', pg_temp.cobrado(40), 300);
UPDATE public.tabela_preco_gravacao_oficial SET faturamento_minimo = -1 WHERE codigo_tabela = 'E223-PISO';
SELECT pg_temp.confere('mínimo negativo nunca reduz o preço', pg_temp.cobrado(40), 40);
UPDATE public.tabela_preco_gravacao_oficial SET faturamento_minimo = 0 WHERE codigo_tabela = 'E223-PISO';
SELECT pg_temp.confere('faturamento_minimo zero desliga o piso', pg_temp.cobrado(40), 40);
UPDATE public.tabela_preco_gravacao_oficial SET faturamento_minimo = NULL, custo_setup = 0 WHERE codigo_tabela = 'E223-PISO';
SELECT pg_temp.confere('sem mínimo e sem setup: mantém o calculado', pg_temp.cobrado(40), 40);
UPDATE public.tabela_preco_gravacao_oficial SET custo_setup = 100 WHERE codigo_tabela = 'E223-PISO';

-- Gravação do orçamento, pela mesma RPC da tela, como usuário logado comum.
SELECT set_config('request.jwt.claims',
  '{"sub":"e2230000-0000-4000-8000-000000000001","role":"authenticated"}', true);

CREATE FUNCTION pg_temp.salva(_qtd integer, _gravacao numeric) RETURNS public.quotes LANGUAGE sql AS $$
  SELECT public.create_quote_transactional(
    jsonb_build_object('organization_id', 'e2230000-0000-4000-8000-000000000002',
                       'client_name', 'Cliente fictício', 'status', 'draft'),
    jsonb_build_array(jsonb_build_object(
      'product_id', 'e2230000-0000-4000-8000-000000000005', 'product_name', 'Produto E223',
      'quantity', _qtd, 'unit_price', 5, 'color_name', 'Branco',
      'personalizations', CASE WHEN _gravacao IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(
        jsonb_build_object('technique_name', 'E223 piso', 'location_code', 'L1',
          'colors_count', 1, 'unit_cost', 1, 'total_cost', _gravacao,
          'notes', 'Frente — E223-PISO')) END)))
$$;

DO $$
BEGIN
  PERFORM pg_temp.salva(40, 40);
  RAISE EXCEPTION 'E223 falhou: orçamento com gravação abaixo do mínimo foi salvo';
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'ok | salvar 40 quando o mínimo é 100 é recusado';
END $$;

CREATE TEMP TABLE e223_salvo AS SELECT * FROM pg_temp.salva(40, 100);
CREATE TEMP TABLE e223_sem_gravacao AS SELECT * FROM pg_temp.salva(40, NULL);
-- Os totais são recalculados por gatilho adiado até o commit; força agora.
SET CONSTRAINTS ALL IMMEDIATE;
SELECT pg_temp.confere('banco: gravação salva com o mínimo',
  (SELECT sum(p.total_cost) FROM public.quote_item_personalizations p
     JOIN public.quote_items i ON i.id = p.quote_item_id
    WHERE i.quote_id = (SELECT id FROM e223_salvo)), 100);
SELECT pg_temp.confere('banco: total = 40 x 5 + mínimo 100 (não 40 x 1)',
  (SELECT total FROM public.quotes WHERE id = (SELECT id FROM e223_salvo)), 300);
SELECT pg_temp.confere('item sem gravação não paga mínimo',
  (SELECT total FROM public.quotes WHERE id = (SELECT id FROM e223_sem_gravacao)), 200);

-- Sem permissão: usuário comum não altera o mínimo.
SET LOCAL ROLE authenticated;
UPDATE public.tabela_preco_gravacao_oficial SET faturamento_minimo = 0 WHERE codigo_tabela = 'E223-PISO';
RESET ROLE;
SELECT pg_temp.confere('usuário comum não muda o mínimo',
  (SELECT count(*) FROM public.tabela_preco_gravacao_oficial
    WHERE codigo_tabela = 'E223-PISO' AND faturamento_minimo IS NULL), 1);

ROLLBACK;
