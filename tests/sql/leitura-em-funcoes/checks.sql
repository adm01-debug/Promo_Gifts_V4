-- E122 (20270108100000): o que cada papel recebe das quatro funcoes. Dados ficticios, tudo desfeito no fim.
-- Exige banco descartavel com a estrutura real e superusuario:
--   psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f tests/sql/leitura-em-funcoes/checks.sql
BEGIN;
SET LOCAL session_replication_role = replica; -- so para montar os dados sem gatilhos nem FKs

INSERT INTO public.user_roles (user_id, role) VALUES
  ('e1220000-0000-4000-8000-000000000001', 'vendedor'),
  ('e1220000-0000-4000-8000-000000000002', 'coordenador'),
  ('e1220000-0000-4000-8000-000000000003', 'supervisor');
INSERT INTO public.suppliers (id, name, code)
  VALUES ('bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', 'Fornecedor Ficticio', 'E122');
INSERT INTO public.products (id, name, sku, sku_promo, category_id, supplier_id, is_active, stock_quantity, sale_price, cost_price)
  VALUES ('e1220000-0000-4000-8000-000000000010', 'Produto E122', 'E122-P', 'E122-P',
          'e1220000-0000-4000-8000-000000000011', 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', true, 0, 20, 7);
INSERT INTO public.product_variants (id, product_id, sku, name, attributes, is_active, stock_quantity)
  VALUES ('e1220000-0000-4000-8000-000000000020', 'e1220000-0000-4000-8000-000000000010', 'E122-V', 'V', '{}', true, 10);
INSERT INTO public.variant_supplier_sources (organization_id, variant_id, supplier_id, is_active, quantity, cost_price)
  VALUES ('e1220000-0000-4000-8000-000000000011', 'e1220000-0000-4000-8000-000000000020',
          'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0', true, 10, 7);
INSERT INTO public.tabela_preco_gravacao_oficial (id, codigo_tabela, nome, ativo, custo_setup, markup_percent, usa_faixa_dimensional)
  VALUES ('e1220000-0000-4000-8000-000000000030', 'E122-T', 'Tecnica E122', true, 50, 100, false);
INSERT INTO public.tabela_preco_gravacao_oficial_faixa (tabela_preco_gravacao_id, quantidade_minima, preco_unitario)
  VALUES ('e1220000-0000-4000-8000-000000000030', 1, 3);
INSERT INTO public.print_area_techniques (id, tabela_preco_id, max_width, max_height, product_id, location_code, location_name, is_active)
  VALUES ('e1220000-0000-4000-8000-000000000040', 'e1220000-0000-4000-8000-000000000030', 10, 10,
          'e1220000-0000-4000-8000-000000000010', 'A', 'Frente', true);
SET LOCAL session_replication_role = origin;

CREATE FUNCTION pg_temp.confere(p_sub text, p_ve_custo boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE inv jsonb; dis jsonb; pr jsonb; op jsonb; err jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_sub, 'role', 'authenticated')::text, true);
  inv := public.get_inventory_health()::jsonb;
  dis := public.fn_get_discontinued_products('E122')->'items'->0;
  pr  := public.fn_get_customization_price('e1220000-0000-4000-8000-000000000040', 100);
  op  := public.fn_get_product_customization_options('e1220000-0000-4000-8000-000000000010')#>'{locations,0,options,0}';
  err := public.fn_get_customization_price('e1220000-0000-4000-8000-000000000040', 0);

  -- o que continua igual para todos
  ASSERT (inv#>>'{inventory,total_units}')::numeric >= 10, 'unidades';
  ASSERT (dis->>'sale_price')::numeric = 20, 'preco de venda do descontinuado';
  ASSERT (pr->>'success')::boolean, pr::text;
  ASSERT (pr->>'preco_unitario')::numeric = 6 AND (pr->>'setup_total')::numeric = 100, 'venda: ' || pr::text;
  ASSERT op->>'technique_id' = 'e1220000-0000-4000-8000-000000000040', 'opcoes';
  ASSERT NOT (err->>'success')::boolean AND err::text !~* 'custo|cost', 'erro: ' || err::text;

  IF p_ve_custo THEN
    ASSERT (inv#>>'{inventory,total_value}')::numeric >= 70, 'valor do estoque';
    ASSERT (dis->>'cost_price')::numeric = 7, 'custo do descontinuado';
    ASSERT (pr#>>'{markup,custo_unitario}')::numeric = 3, 'custo unitario';
    ASSERT (pr#>>'{markup,custo_setup_tabela}')::numeric = 50, 'custo de setup';
    ASSERT (pr#>>'{faixa,preco}')::numeric = 3, 'preco da faixa';
    ASSERT (op->>'custo_setup')::numeric = 50, 'setup nas opcoes';
    ASSERT (pr#>>'{markup,markup_pct}')::numeric = 100 AND (op->>'markup_percent')::numeric = 100, 'percentual';
  ELSE
    ASSERT inv#>>'{inventory,total_value}' IS NULL AND inv#>>'{inventory,note}' IS NULL, 'valor do estoque veio';
    ASSERT dis->>'cost_price' IS NULL, 'custo do descontinuado veio';
    ASSERT pr#>>'{markup,custo_unitario}' IS NULL, 'custo unitario veio';
    ASSERT pr#>>'{markup,custo_setup_tabela}' IS NULL, 'custo de setup veio';
    ASSERT pr#>>'{faixa,preco}' IS NULL, 'preco da faixa veio';
    ASSERT op->>'custo_setup' IS NULL, 'setup nas opcoes veio';
    ASSERT pr#>>'{markup,markup_pct}' IS NULL AND op->>'markup_percent' IS NULL, 'percentual veio';
  END IF;
  RETURN 'ok ' || p_sub;
END $$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.confere('e1220000-0000-4000-8000-000000000001', false) AS vendedor;
SELECT pg_temp.confere('e1220000-0000-4000-8000-000000000002', false) AS coordenador;
SELECT pg_temp.confere('e1220000-0000-4000-8000-000000000003', true)  AS supervisor;
RESET ROLE;

-- visitante nao executa nenhuma das quatro
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.get_inventory_health()',
    'public.fn_get_discontinued_products(text,text,text,integer,integer)',
    'public.fn_get_customization_price(uuid,integer,integer,numeric,numeric,integer)',
    'public.fn_get_product_customization_options(uuid)'] LOOP
    ASSERT NOT has_function_privilege('anon', f, 'EXECUTE'), 'visitante executa ' || f;
    ASSERT has_function_privilege('authenticated', f, 'EXECUTE'), 'logado sem execucao ' || f;
    ASSERT (SELECT prosecdef AND proconfig::text LIKE '%search_path%' FROM pg_proc WHERE oid = f::regprocedure), 'search_path ' || f;
  END LOOP;
END $$;
ROLLBACK;
