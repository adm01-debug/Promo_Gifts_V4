-- Rollback de 20261201050005_quotes_block_delete_approved_converted
-- Restaura o estado de produção de 2026-12-01: public.quotes sem trigger
-- BEFORE DELETE e sem a função fn_quotes_block_delete_protected.
-- NAO usar em condições normais: volta a permitir apagar orçamento
-- aprovado/convertido (e, em cascata, itens, versões e histórico).

DROP TRIGGER IF EXISTS trg_quotes_block_delete_protected ON public.quotes;
DROP FUNCTION IF EXISTS public.fn_quotes_block_delete_protected();
