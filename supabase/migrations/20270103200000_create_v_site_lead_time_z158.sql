-- =============================================================================
-- Z-158: prazo de producao por produto para o site Promo_Brindes_V1
--
-- A ZD-09 adiou esta view em 12/12/2026 por supor que "a tabela
-- production_lead_time_calendar nao existe". Nao e preciso tabela nova: o prazo
-- ja mora em products.lead_time_days, em dias uteis, e esta preenchido.
-- Conferido por SELECT em producao (doufsxqlfjyuvxuezpln) em 2026-12-29:
--   products: 8.665 linhas, 0 com lead_time_days nulo;
--   4.962 produtos com 2 dias uteis, 1.460 com 5, o resto em outros valores.
--
-- ZD-11: nao existe prazo generico no site. A view so devolve SKU que tem prazo
-- proprio (lead_time_days > 0); sem prazo, o SKU nao aparece e a camada de prazo
-- fica ausente em src/components/product/LeadTime.tsx, como o plano manda.
-- Sem custo, margem ou fornecedor: so SKU e dias uteis.
-- Rollback: supabase/rollbacks/20270103200000_rollback.sql
-- =============================================================================

CREATE OR REPLACE VIEW public.v_site_lead_time AS
SELECT
  p.sku,
  p.category_id,
  p.lead_time_days AS dias_uteis
FROM public.products p
WHERE p.is_active = true
  AND p.lead_time_days IS NOT NULL
  AND p.lead_time_days > 0
  AND p.lead_time_days <= 365;

COMMENT ON VIEW public.v_site_lead_time IS
  'Z-158 / ZD-09 (29-12-2026): dias uteis de producao por SKU para o site. '
  'Sai de products.lead_time_days; SKU sem prazo proprio nao aparece (ZD-11, sem prazo generico).';

REVOKE INSERT, UPDATE, DELETE ON public.v_site_lead_time
  FROM anon, authenticated, public;

GRANT SELECT ON public.v_site_lead_time TO anon, authenticated;
