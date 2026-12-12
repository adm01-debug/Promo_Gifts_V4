-- Rollback: 20261208220000_fn_produtos_categoria_a_revisar
-- Remove as funções da fila "Categoria a revisar" e do salvar. Nenhum dado é tocado.
-- Efeito no front: /admin/categoria-a-revisar mostra o estado de erro (função inexistente);
-- o resto do admin não depende dela.
DROP FUNCTION IF EXISTS public.fn_produtos_categoria_a_revisar(uuid, text, integer, integer);
DROP FUNCTION IF EXISTS public.fn_definir_categoria_produto(uuid, uuid);
