-- Rollback de 20261223200000_revoke_anon_composicoes_produto.sql
-- Devolve o SELECT de `anon` em public.mv_product_compositions ao estado anterior
-- (grant que vinha das migrations de bootstrap da view).
GRANT SELECT ON public.mv_product_compositions TO anon;

COMMENT ON VIEW public.mv_product_compositions IS NULL;