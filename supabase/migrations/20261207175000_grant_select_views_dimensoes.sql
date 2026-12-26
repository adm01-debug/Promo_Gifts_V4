-- Migration: 20261207175000_grant_select_views_dimensoes
-- Rollback: supabase/rollbacks/20261207175000_rollback.sql
--
-- Objetivo: dar leitura ao papel `authenticated` nas duas views de auditoria de
-- dimensoes, para que a tela de qualidade de dimensoes e peso
-- (/admin/descontinuados) consiga abrir. Hoje so `service_role` le, e o front
-- recebe `permission denied for view`.
--
-- Estado medido em producao (doufsxqlfjyuvxuezpln, 2026-12-07):
--   v_products_dimensions_audit      security_invoker=true  authenticated SELECT=false
--   v_dimensions_source_divergence   security_invoker=true  authenticated SELECT=false
--   suppliers (tabela base)          RLS=true, 5 politicas, authenticated SELECT=false
--                                    mas authenticated JA tem INSERT/UPDATE/DELETE
--                                    e a politica `suppliers_authenticated_read`
--                                    (SELECT, role authenticated, USING true) existe
--                                    sem o GRANT correspondente — politica morta.
--
-- Por que suppliers NAO entra aqui (correcao de 2026-12-12): as duas views sao
-- `security_invoker=true`, logo precisam de SELECT na tabela base — mas SO nas
-- colunas que elas leem. As duas usam exclusivamente `s.id` e `s.name`
-- (dump de producao supabase/baseline/20261210160000_baseline_schema.sql:94310-94341
-- e :95762-95810), e `authenticated` JA tem SELECT nessas duas colunas
-- (mesmo dump, :122382 `GRANT SELECT("id")` e :122386 `GRANT SELECT("name")`).
--
-- A versao anterior desta migration trazia `GRANT SELECT ON public.suppliers TO
-- authenticated`, um GRANT de tabela inteira. Ele cobriria TODAS as colunas,
-- inclusive `suppliers.api_credentials`, desfazendo
-- 20261107180000_security_fix_suppliers_authenticated_credential_leak_v2.sql
-- (que trocou o GRANT de tabela por GRANT por coluna nas 41 colunas nao-secretas)
-- e 20260611001048_security_fix_suppliers_authenticated_credential_leak.sql.
-- Seria a terceira reincidencia do mesmo vazamento. A migration nao estava
-- aplicada em producao quando isto foi corrigido
-- (supabase/baseline/20261210160000_ledger_versions.json nao tem 20261207175000),
-- entao nada vazou.
--
-- A politica `suppliers_authenticated_read` continua restrita ao que o GRANT por
-- coluna permite; a RLS continua valendo e filtrando as linhas.
--
-- `products` (a outra base) ja tem SELECT para authenticated, com RLS e 5 politicas.
--
-- O que a tela passa a mostrar (contado no banco em 2026-12-07, produtos ativos):
--   426 sem nenhuma dimensao · 378 sem peso · 2.951 sem fonte declarada
--   22 com medida fisicamente impossivel (todas acima de 2 m, severity=critical),
--      ex.: ER143B 330 x 1400 cm pesando 1,6 kg; IS-01500 500 cm pesando 219 g.
--   Frete e calculado por medida e peso: cada um desses erra o frete do pedido.

BEGIN;

GRANT SELECT ON public.v_products_dimensions_audit TO authenticated;
GRANT SELECT ON public.v_dimensions_source_divergence TO authenticated;

-- FECHAMENTO DO VAZAMENTO (2026-12-12): a guarda acima so aborta; ela nunca
-- reparou nada. Medido em producao: `authenticated` tem SELECT de TABELA em
-- public.suppliers (herdado de GRANT ON suppliers por agente antigo), o que
-- inclui `api_credentials`. A tela nao precisa disso: as duas views leem
-- apenas s.id e s.name. Aqui o grant de tabela e trocado pelo grant por coluna,
-- preservando id, name, code e as colunas operacionais que o front ja edita.
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.suppliers FROM authenticated;
GRANT SELECT (
  id, name, code, cnpj, contact_name, email, phone, address, active, created_at,
  website, contact_person, payment_terms, delivery_time_days, minimum_order_value,
  notes, updated_at, organization_id, trading_name, api_type, api_base_url,
  min_order_value, shipping_terms, default_markup_percent, is_product_supplier,
  is_engraving_supplier, sync_enabled, sync_interval_minutes, last_full_sync_at,
  last_sync_status, last_sync_error, api_rate_limit_per_hour, priority,
  api_requests_current_hour, api_requests_reset_at, state_uf, tax_regime,
  inscricao_estadual, phone2, logo_url, low_stock_threshold
) ON public.suppliers TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;

-- Pos-condicao: falha a migration se api_credentials estiver legivel por
-- anon/authenticated. Mesma guarda de
-- 20261107180000_security_fix_suppliers_authenticated_credential_leak_v2.sql,
-- repetida aqui para travar a reincidencia no apply desta migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'suppliers'
      AND column_name = 'api_credentials'
      AND privilege_type = 'SELECT'
      AND grantee IN ('anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'api_credentials legivel por anon/authenticated: GRANT de tabela em public.suppliers reincidiu';
  END IF;
END $$;

COMMIT;
