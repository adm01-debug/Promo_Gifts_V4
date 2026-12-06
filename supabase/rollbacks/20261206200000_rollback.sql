-- Rollback de 20261206200000_marcas_gravacao_reaplica_tecnicas
-- Remove o gatilho e as funções. As técnicas já ligadas/desligadas por marcas ficam como estão
-- (são decisões da produção registradas no cadastro).
DROP TRIGGER IF EXISTS trg_ppa_sync_tecnicas ON public.product_print_attributes;
DROP FUNCTION IF EXISTS public.trg_product_print_attributes_sync();
DROP FUNCTION IF EXISTS public.fn_product_print_attributes_sync(uuid);
