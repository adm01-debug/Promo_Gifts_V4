-- Rollback: 20261205170000_fn_products_by_technique
-- Remove a função do filtro de técnicas. Nenhum dado é tocado.
-- Efeito no front: useProductsByTechnique recebe erro, registra no logger e a
-- grade não é zerada (degradação); a seção Técnicas continua visível.
DROP FUNCTION IF EXISTS public.fn_products_by_technique(text[]);
