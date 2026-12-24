-- Rollback do seed da personalização por grupo (Vision360).
-- Apaga somente os 13 grupos criados pela 20261220080000; as tabelas filhas
-- (componentes, locais, técnicas por local, membros) caem por ON DELETE CASCADE.
-- Nada que já existia antes da migration é tocado: a migration só faz INSERT e
-- aborta (WHERE NOT EXISTS) quando o grupo já existe, então um grupo com o mesmo
-- group_code que não veio dela é preservado apenas se tiver sido criado depois,
-- caso em que este rollback o levaria junto — por isso, confira antes de rodar:
--   SELECT group_code, created_at FROM public.product_groups
--   WHERE group_code IN ('camiseta','sacochila','mochila','bolsa_termica','caneca',
--     'guarda_chuva','guarda_sol','caderno','caderneta','faca','sacola','copo','cordao_cracha');

BEGIN;

DELETE FROM public.product_group_members m
USING public.product_groups g
WHERE m.product_group_id = g.id
  AND g.group_code IN (
    'camiseta','sacochila','mochila','bolsa_termica','caneca','guarda_chuva',
    'guarda_sol','caderno','caderneta','faca','sacola','copo','cordao_cracha'
  );

DELETE FROM public.product_groups
WHERE group_code IN (
  'camiseta','sacochila','mochila','bolsa_termica','caneca','guarda_chuva',
  'guarda_sol','caderno','caderneta','faca','sacola','copo','cordao_cracha'
);

COMMIT;
