-- Vazamento cross-tenant: `public.mv_product_compositions` estava com SELECT liberado
-- para `anon`, e e um wrapper `SECURITY DEFINER` sobre `analytics.mv_product_compositions`.
-- Medido em producao em 2026-12-13: sessao `anon` (apenas a anon key publica do bundle)
-- devolvia 8537 linhas com `organization_id`, `product_name` e `materials_detail` de todos
-- os tenants. Nenhuma rota publica consome essa view (`v_product_compositions_public` e a
-- versao que o catalogo usa e nao expoe `organization_id`), entao o grant era so sobra.
--
-- Mantem o wrapper como DEFINER: o incidente de 2026-07-17 (403 em massa no PostgREST)
-- veio justamente de converter wrapper de `analytics` para `security_invoker = true`.
-- O controle aqui e o GRANT, nao o modo de execucao.

REVOKE SELECT ON public.mv_product_compositions FROM anon;

-- Reafirma o acesso de quem precisa: usuarios logados e service_role.
GRANT SELECT ON public.mv_product_compositions TO authenticated;
GRANT SELECT ON public.mv_product_compositions TO service_role;

COMMENT ON VIEW public.mv_product_compositions IS
  'Composicao de material por produto (wrapper de analytics.mv_product_compositions). '
  'SELECT de anon revogado em 2026-12-13: expunha organization_id de todos os tenants.';