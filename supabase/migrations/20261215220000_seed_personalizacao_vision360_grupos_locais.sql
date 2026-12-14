-- RE-VERSIONADA para 20261215220000 (recuperada em 15/12/2026 do branch fix4752).
-- O numero original (20261208210000) ja esta ocupado por `20261208210000_depara_categoria_mais_especifica.sql`,
-- por isso o arquivo nao podia viver no repo com a versao antiga. Em producao este seed JA esta
-- aplicado em 2026-12-14 sob a versao 20261215220000 (commit direto no banco, conferido linha a
-- linha): 13 grupos, 13 componentes, 44 locais, 484 tecnicas por local, 1809 membros. Reaplicar
-- aqui e no-op (idempotente). As 4 versoes antigas (20261208210000, 20261212190000,
-- 20261213170000, 20261214155000) NUNCA chegaram ao banco: a 20261208210000 esta ocupada por
-- `20261208210000_depara_categoria_mais_especifica.sql`, por isso este arquivo nao podia viver
-- no repo com a versao antiga.
--
-- Seed da personalização por grupo de produto — dados reais do Vision360
-- Fonte: `\\192.168.1.200\Gestão\40 - SISTEMAS\Promo Gifts\04 - Dados\Cadastro de Personalização - Vision360`
--   · `Cadastro - Local - Personalização.xlsx` (13 categorias, 44 locais)
-- Medido ao vivo em 2026-12-08 (`doufsxqlfjyuvxuezpln`): `product_groups` 0,
-- `product_group_components` 0, `product_group_locations` 0,
-- `product_group_location_techniques` 0, `product_group_members` 0 — a herança de
-- personalização por grupo (`GroupInheritance.tsx`, `useGroupPersonalization.ts`,
-- `ProductPersonalizationRules.tsx`) existe inteira no código e não tinha um único dado.
--
-- O que esta migration faz (somente INSERT, idempotente, nenhuma linha existente é tocada):
--   1. 13 grupos = as 13 categorias de produto do cadastro Vision360;
--   2. um componente "PRODUTO" por grupo (é nele que os locais penduram);
--   3. 44 locais exatamente como no cadastro (nome e ordem originais);
--   4. todas as técnicas ativas de `personalization_techniques` em cada local
--      (o admin desativa o que não se aplica — não existe no Vision360 uma matriz
--      local × técnica preenchida; a planilha `Técnicas - Produtos` só tem a linha
--      da camiseta 3017MM e não serve como fonte);
--   5. membros: todo produto cujo `category_id`/`main_category_id` desça da
--      categoria-raiz do grupo, com `use_group_rules = true`.
--
-- Reversível por `supabase/rollbacks/20261208210000_rollback.sql`.

BEGIN;

INSERT INTO public.product_groups (group_code, group_name, description)
SELECT v.group_code, v.group_name, v.description
FROM (VALUES
  ('camiseta', 'Camiseta', 'Camisetas', 'Camisetas'),
  ('sacochila', 'Sacochila', 'Sacochila (Mochila Saco)', 'Sacochila (Mochila Saco)'),
  ('mochila', 'Mochila', 'Mochilas', 'Mochilas'),
  ('bolsa_termica', 'Bolsa Térmica', 'Bolsas Térmicas', 'Bolsa Térmica'),
  ('caneca', 'Caneca', 'Canecas', 'Canecas'),
  ('guarda_chuva', 'Guarda Chuva', 'Guarda Chuva', 'Guarda Chuva'),
  ('guarda_sol', 'Guarda Sol', 'Guarda Sol', 'Guarda Sol'),
  ('caderno', 'Caderno', 'Cadernos', 'Caderno'),
  ('caderneta', 'Caderneta', 'Cadernetas', 'Caderneta'),
  ('faca', 'Faca', 'Facas', 'Faca'),
  ('sacola', 'Sacola', 'Sacola | Ecobag', 'Sacola'),
  ('copo', 'Copo', 'Copos', 'Copo'),
  ('cordao_cracha', 'Cordão de Crachá', 'Cordão de Crachá', 'Cordão de Crachá')
) AS v(group_code, group_name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.product_groups g WHERE g.group_code = v.group_code
);

INSERT INTO public.product_group_components
  (product_group_id, component_code, component_name, sort_order, is_personalizable)
SELECT g.id, 'PRODUTO', 'Produto', 0, true
FROM (VALUES
  ('camiseta', '65ebab67-60fc-40e3-ad28-360fa9694618'),
  ('sacochila', '7694a42b-8373-4228-8a65-6e0026b27df4'),
  ('mochila', 'f285c7c7-f143-4ed8-b33d-6b899d517ee3'),
  ('bolsa_termica', '0c81e762-50da-44b9-bfb8-93ab0e7c2e92'),
  ('caneca', '05bfe651-78c7-4a26-8a62-aba0d72ca2af'),
  ('guarda_chuva', 'b91053cd-c7f9-4e6a-b8ed-ee226071b4d6'),
  ('guarda_sol', '0a331b2e-2c85-457e-8789-cfe4c2f26b76'),
  ('caderno', '6cb31750-9fb9-45ab-9b0e-61a613c2cc6b'),
  ('caderneta', '78467eb5-6bdb-4b2c-ab17-d4b54a422bf1'),
  ('faca', '3b9ed754-5ec2-4c00-b144-6a28387f5faa'),
  ('sacola', 'e0000000-0000-0000-0000-000000000000'),
  ('copo', 'c1f4d633-7fd7-40f5-8fdc-fbc35daac8a2'),
  ('cordao_cracha', 'b7c5b005-d492-4c58-adbb-7f9c37b0404c')
) AS v(group_code, category_id)
JOIN public.product_groups g ON g.group_code = v.group_code
WHERE NOT EXISTS (
  SELECT 1 FROM public.product_group_components c
  WHERE c.product_group_id = g.id AND c.component_code = 'PRODUTO'
);

INSERT INTO public.product_group_locations
  (group_component_id, location_code, location_name, sort_order)
SELECT c.id, v.location_code, v.location_name, v.sort_order
FROM (VALUES
  ('camiseta', 'frente', 'Frente', 0),
  ('camiseta', 'costas', 'Costas', 1),
  ('camiseta', 'manga_direita', 'Manga Direita', 2),
  ('camiseta', 'manga_esquerda', 'Manga Esquerda', 3),
  ('sacochila', 'frente', 'Frente', 0),
  ('sacochila', 'verso', 'Verso', 1),
  ('mochila', 'frente', 'Frente', 0),
  ('mochila', 'bolso', 'Bolso', 1),
  ('mochila', 'alca_direita', 'Alça Direita', 2),
  ('mochila', 'alca_esquerda', 'Alça Esquerda', 3),
  ('mochila', 'topo', 'Topo', 4),
  ('bolsa_termica', 'frente', 'Frente', 0),
  ('bolsa_termica', 'verso', 'Verso', 1),
  ('bolsa_termica', 'topo', 'Topo', 2),
  ('bolsa_termica', 'lateral_direita', 'Lateral Direita', 3),
  ('bolsa_termica', 'lateral_esquerda', 'Lateral Esquerda', 4),
  ('caneca', 'frente', 'Frente', 0),
  ('caneca', 'verso', 'Verso', 1),
  ('caneca', '360', '360º', 2),
  ('guarda_chuva', 'gomo_1', 'Gomo 1', 0),
  ('guarda_chuva', 'gomo_2', 'Gomo 2', 1),
  ('guarda_chuva', 'gomo_3', 'Gomo 3', 2),
  ('guarda_chuva', 'gomo_4', 'Gomo 4', 3),
  ('guarda_chuva', 'fita', 'Fita', 4),
  ('guarda_sol', 'gomo_1', 'Gomo 1', 0),
  ('guarda_sol', 'gomo_2', 'Gomo 2', 1),
  ('guarda_sol', 'gomo_3', 'Gomo 3', 2),
  ('guarda_sol', 'gomo_4', 'Gomo 4', 3),
  ('guarda_sol', 'fita', 'Fita', 4),
  ('caderno', 'frente', 'Frente', 0),
  ('caderno', 'verso', 'Verso', 1),
  ('caderneta', 'frente', 'Frente', 0),
  ('caderneta', 'verso', 'Verso', 1),
  ('faca', 'lamina_frente', 'Lâmina - Frente', 0),
  ('faca', 'lamina_verso', 'Lâmina - Verso', 1),
  ('faca', 'cabo_frente', 'Cabo - Frente', 2),
  ('faca', 'cabo_verso', 'Cabo - Verso', 3),
  ('sacola', 'lado_a', 'Lado A', 0),
  ('sacola', 'lado_b', 'Lado B', 1),
  ('copo', 'lado_a', 'Lado A', 0),
  ('copo', 'lado_b', 'Lado B', 1),
  ('copo', '360', '360º', 2),
  ('cordao_cracha', 'frente', 'Frente', 0),
  ('cordao_cracha', 'verso', 'Verso', 1)
) AS v(group_code, location_code, location_name, sort_order)
JOIN public.product_groups g ON g.group_code = v.group_code
JOIN public.product_group_components c
  ON c.product_group_id = g.id AND c.component_code = 'PRODUTO'
WHERE NOT EXISTS (
  SELECT 1 FROM public.product_group_locations l
  WHERE l.group_component_id = c.id AND l.location_code = v.location_code
);

INSERT INTO public.product_group_location_techniques
  (group_location_id, technique_id, is_active, is_default)
SELECT l.id, t.id, true, false
FROM public.product_group_locations l
JOIN public.product_group_components c ON c.id = l.group_component_id
JOIN public.product_groups g ON g.id = c.product_group_id
CROSS JOIN public.personalization_techniques t
WHERE g.group_code IN (
  SELECT v.group_code FROM (VALUES
  ('camiseta', '65ebab67-60fc-40e3-ad28-360fa9694618'),
  ('sacochila', '7694a42b-8373-4228-8a65-6e0026b27df4'),
  ('mochila', 'f285c7c7-f143-4ed8-b33d-6b899d517ee3'),
  ('bolsa_termica', '0c81e762-50da-44b9-bfb8-93ab0e7c2e92'),
  ('caneca', '05bfe651-78c7-4a26-8a62-aba0d72ca2af'),
  ('guarda_chuva', 'b91053cd-c7f9-4e6a-b8ed-ee226071b4d6'),
  ('guarda_sol', '0a331b2e-2c85-457e-8789-cfe4c2f26b76'),
  ('caderno', '6cb31750-9fb9-45ab-9b0e-61a613c2cc6b'),
  ('caderneta', '78467eb5-6bdb-4b2c-ab17-d4b54a422bf1'),
  ('faca', '3b9ed754-5ec2-4c00-b144-6a28387f5faa'),
  ('sacola', 'e0000000-0000-0000-0000-000000000000'),
  ('copo', 'c1f4d633-7fd7-40f5-8fdc-fbc35daac8a2'),
  ('cordao_cracha', 'b7c5b005-d492-4c58-adbb-7f9c37b0404c')
) AS v(group_code, category_id)
)
  AND t.is_active
  AND NOT EXISTS (
    SELECT 1 FROM public.product_group_location_techniques lt
    WHERE lt.group_location_id = l.id AND lt.technique_id = t.id
  );

WITH RECURSIVE raizes(group_code, category_id) AS (
  SELECT v.group_code, v.category_id::uuid
  FROM (VALUES
  ('camiseta', '65ebab67-60fc-40e3-ad28-360fa9694618'),
  ('sacochila', '7694a42b-8373-4228-8a65-6e0026b27df4'),
  ('mochila', 'f285c7c7-f143-4ed8-b33d-6b899d517ee3'),
  ('bolsa_termica', '0c81e762-50da-44b9-bfb8-93ab0e7c2e92'),
  ('caneca', '05bfe651-78c7-4a26-8a62-aba0d72ca2af'),
  ('guarda_chuva', 'b91053cd-c7f9-4e6a-b8ed-ee226071b4d6'),
  ('guarda_sol', '0a331b2e-2c85-457e-8789-cfe4c2f26b76'),
  ('caderno', '6cb31750-9fb9-45ab-9b0e-61a613c2cc6b'),
  ('caderneta', '78467eb5-6bdb-4b2c-ab17-d4b54a422bf1'),
  ('faca', '3b9ed754-5ec2-4c00-b144-6a28387f5faa'),
  ('sacola', 'e0000000-0000-0000-0000-000000000000'),
  ('copo', 'c1f4d633-7fd7-40f5-8fdc-fbc35daac8a2'),
  ('cordao_cracha', 'b7c5b005-d492-4c58-adbb-7f9c37b0404c')
) AS v(group_code, category_id)
),
arvore(group_code, category_id) AS (
  SELECT group_code, category_id FROM raizes
  UNION
  SELECT a.group_code, c.id
  FROM arvore a
  JOIN public.categories c ON c.parent_id = a.category_id
)
INSERT INTO public.product_group_members (product_group_id, product_id, use_group_rules)
SELECT DISTINCT g.id, p.id::text, true
FROM arvore a
JOIN public.product_groups g ON g.group_code = a.group_code
JOIN public.products p ON p.category_id = a.category_id OR p.main_category_id = a.category_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.product_group_members m
  WHERE m.product_group_id = g.id AND m.product_id = p.id::text
);

COMMIT;
