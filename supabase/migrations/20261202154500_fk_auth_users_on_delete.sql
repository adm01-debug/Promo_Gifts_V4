-- Migration: 20261202154500_fk_auth_users_on_delete
-- Rollback: supabase/rollbacks/20261202154500_rollback.sql
--
-- P1 da revalidacao: excluir um usuario falha por violacao de chave
-- estrangeira, porque 19 FKs para auth.users estao em ON DELETE NO ACTION.
-- Direito de exclusao (LGPD) depende de a exclusao funcionar.
--
-- MEDIDO em producao (doufsxqlfjyuvxuezpln) em 2026-12-02: das FKs que apontam
-- para auth.users, 41 usam CASCADE, 27 SET NULL, 1 RESTRICT e 19 NO ACTION.
-- Ou seja: o projeto JA tem convencao, e estas 19 sao as excecoes.
--
-- COMO ESCOLHI A ACAO DE CADA UMA, e por que CASCADE seria perigoso:
--
-- 17 das 19 sao colunas de AUTORIA (`created_by`, `updated_by`, `reviewed_by`,
-- `approved_by`, `rejected_by`, `verified_by`, `imported_by`, `requested_by`)
-- ou de uso (`ai_usage_logs.user_id`, `ai_routing_decisions.user_id`). Para
-- essas, a acao certa e SET NULL: o registro de negocio FICA e so a autoria se
-- perde. CASCADE ali seria destrutivo — em `orders.created_by`, apagaria
-- PEDIDOS ao excluir o vendedor que os criou.
--
-- 1 e CASCADE de verdade: `password_reset_requests.user_id`. O pedido de reset
-- nao tem sentido sem o usuario, e e dado pessoal que deve sair junto.
--
-- 18 destas 19 colunas sao anulaveis (conferido em `pg_attribute.attnotnull`),
-- entao SET NULL e possivel. A excecao e `quote_history.user_id`, que e
-- NOT NULL: fica de fora desta migration, ver abaixo.
--
-- O QUE ESTA MIGRATION *NAO* RESOLVE, dito claramente: `quote_history.user_id`
-- segue em NO ACTION. Excluir usuario que tenha historico de orcamento vai
-- continuar falhando. Para resolver seria preciso tornar a coluna anulavel, e
-- isso sai do escopo de uma troca de FK: `src/hooks/quotes/useQuoteHistory.ts:9`
-- e `src/integrations/supabase/types.ts` declaram `user_id: string`
-- (nao-nulo), entao exige mudanca de front e regeneracao de tipos — que tem
-- gate proprio (check-types-inventory-drift). Medido: a tabela tem 14 linhas e
-- 2 usuarios distintos. Fica como proximo passo, nao como promessa cumprida.
--
-- Sem risco de lock relevante: a maior tabela afetada tem 6.819 linhas
-- estimadas (kit_component_padronizacao); as outras vao de 0 a 1.439.
--
-- Idempotente: cada bloco so recria a constraint se a acao atual nao for a
-- desejada, e usa os nomes de constraint que ja existem.

DO $precondition$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'Precondicao falhou: auth.users nao existe';
  END IF;
END;
$precondition$;

-- ai_function_routing.updated_by: ON DELETE SET NULL
DO $fk_ai_function_routing_updated_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_function_routing_updated_by_fkey'
      AND conrelid = 'public.ai_function_routing'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint ai_function_routing_updated_by_fkey nao existe em public.ai_function_routing — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_function_routing_updated_by_fkey'
        AND conrelid = 'public.ai_function_routing'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.ai_function_routing DROP CONSTRAINT ai_function_routing_updated_by_fkey;
  ALTER TABLE public.ai_function_routing
    ADD CONSTRAINT ai_function_routing_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_ai_function_routing_updated_by$;

-- ai_providers.created_by: ON DELETE SET NULL
DO $fk_ai_providers_created_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_providers_created_by_fkey'
      AND conrelid = 'public.ai_providers'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint ai_providers_created_by_fkey nao existe em public.ai_providers — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_providers_created_by_fkey'
        AND conrelid = 'public.ai_providers'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.ai_providers DROP CONSTRAINT ai_providers_created_by_fkey;
  ALTER TABLE public.ai_providers
    ADD CONSTRAINT ai_providers_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_ai_providers_created_by$;

-- ai_providers.updated_by: ON DELETE SET NULL
DO $fk_ai_providers_updated_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_providers_updated_by_fkey'
      AND conrelid = 'public.ai_providers'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint ai_providers_updated_by_fkey nao existe em public.ai_providers — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_providers_updated_by_fkey'
        AND conrelid = 'public.ai_providers'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.ai_providers DROP CONSTRAINT ai_providers_updated_by_fkey;
  ALTER TABLE public.ai_providers
    ADD CONSTRAINT ai_providers_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_ai_providers_updated_by$;

-- ai_routing_decisions.user_id: ON DELETE SET NULL
DO $fk_ai_routing_decisions_user_id$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_routing_decisions_user_id_fkey'
      AND conrelid = 'public.ai_routing_decisions'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint ai_routing_decisions_user_id_fkey nao existe em public.ai_routing_decisions — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_routing_decisions_user_id_fkey'
        AND conrelid = 'public.ai_routing_decisions'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.ai_routing_decisions DROP CONSTRAINT ai_routing_decisions_user_id_fkey;
  ALTER TABLE public.ai_routing_decisions
    ADD CONSTRAINT ai_routing_decisions_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_ai_routing_decisions_user_id$;

-- ai_usage_logs.user_id: ON DELETE SET NULL
DO $fk_ai_usage_logs_user_id$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_logs_user_id_fkey'
      AND conrelid = 'public.ai_usage_logs'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint ai_usage_logs_user_id_fkey nao existe em public.ai_usage_logs — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_usage_logs_user_id_fkey'
        AND conrelid = 'public.ai_usage_logs'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.ai_usage_logs DROP CONSTRAINT ai_usage_logs_user_id_fkey;
  ALTER TABLE public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_ai_usage_logs_user_id$;

-- attribute_equivalences.verified_by: ON DELETE SET NULL
DO $fk_attribute_equivalences_verified_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'attribute_equivalences_verified_by_fkey'
      AND conrelid = 'public.attribute_equivalences'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint attribute_equivalences_verified_by_fkey nao existe em public.attribute_equivalences — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'attribute_equivalences_verified_by_fkey'
        AND conrelid = 'public.attribute_equivalences'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.attribute_equivalences DROP CONSTRAINT attribute_equivalences_verified_by_fkey;
  ALTER TABLE public.attribute_equivalences
    ADD CONSTRAINT attribute_equivalences_verified_by_fkey FOREIGN KEY (verified_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_attribute_equivalences_verified_by$;

-- categories.created_by: ON DELETE SET NULL
DO $fk_categories_created_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'categories_created_by_fkey'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint categories_created_by_fkey nao existe em public.categories — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'categories_created_by_fkey'
        AND conrelid = 'public.categories'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.categories DROP CONSTRAINT categories_created_by_fkey;
  ALTER TABLE public.categories
    ADD CONSTRAINT categories_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_categories_created_by$;

-- categories.updated_by: ON DELETE SET NULL
DO $fk_categories_updated_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'categories_updated_by_fkey'
      AND conrelid = 'public.categories'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint categories_updated_by_fkey nao existe em public.categories — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'categories_updated_by_fkey'
        AND conrelid = 'public.categories'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.categories DROP CONSTRAINT categories_updated_by_fkey;
  ALTER TABLE public.categories
    ADD CONSTRAINT categories_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_categories_updated_by$;

-- geo_allowed_countries.created_by: ON DELETE SET NULL
DO $fk_geo_allowed_countries_created_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'geo_allowed_countries_created_by_fkey'
      AND conrelid = 'public.geo_allowed_countries'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint geo_allowed_countries_created_by_fkey nao existe em public.geo_allowed_countries — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'geo_allowed_countries_created_by_fkey'
        AND conrelid = 'public.geo_allowed_countries'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.geo_allowed_countries DROP CONSTRAINT geo_allowed_countries_created_by_fkey;
  ALTER TABLE public.geo_allowed_countries
    ADD CONSTRAINT geo_allowed_countries_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_geo_allowed_countries_created_by$;

-- kit_component_enrichment_raw.imported_by: ON DELETE SET NULL
DO $fk_kit_component_enrichment_raw_imported_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'kit_component_enrichment_raw_imported_by_fkey'
      AND conrelid = 'public.kit_component_enrichment_raw'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint kit_component_enrichment_raw_imported_by_fkey nao existe em public.kit_component_enrichment_raw — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'kit_component_enrichment_raw_imported_by_fkey'
        AND conrelid = 'public.kit_component_enrichment_raw'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.kit_component_enrichment_raw DROP CONSTRAINT kit_component_enrichment_raw_imported_by_fkey;
  ALTER TABLE public.kit_component_enrichment_raw
    ADD CONSTRAINT kit_component_enrichment_raw_imported_by_fkey FOREIGN KEY (imported_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_kit_component_enrichment_raw_imported_by$;

-- kit_component_padronizacao.reviewed_by: ON DELETE SET NULL
DO $fk_kit_component_padronizacao_reviewed_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'kit_component_padronizacao_reviewed_by_fkey'
      AND conrelid = 'public.kit_component_padronizacao'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint kit_component_padronizacao_reviewed_by_fkey nao existe em public.kit_component_padronizacao — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'kit_component_padronizacao_reviewed_by_fkey'
        AND conrelid = 'public.kit_component_padronizacao'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.kit_component_padronizacao DROP CONSTRAINT kit_component_padronizacao_reviewed_by_fkey;
  ALTER TABLE public.kit_component_padronizacao
    ADD CONSTRAINT kit_component_padronizacao_reviewed_by_fkey FOREIGN KEY (reviewed_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_kit_component_padronizacao_reviewed_by$;

-- orders.created_by: ON DELETE SET NULL
DO $fk_orders_created_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_created_by_fkey'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint orders_created_by_fkey nao existe em public.orders — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'orders_created_by_fkey'
        AND conrelid = 'public.orders'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.orders DROP CONSTRAINT orders_created_by_fkey;
  ALTER TABLE public.orders
    ADD CONSTRAINT orders_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_orders_created_by$;

-- password_reset_requests.reviewed_by: ON DELETE SET NULL
DO $fk_password_reset_requests_reviewed_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'password_reset_requests_reviewed_by_fkey'
      AND conrelid = 'public.password_reset_requests'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint password_reset_requests_reviewed_by_fkey nao existe em public.password_reset_requests — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'password_reset_requests_reviewed_by_fkey'
        AND conrelid = 'public.password_reset_requests'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.password_reset_requests DROP CONSTRAINT password_reset_requests_reviewed_by_fkey;
  ALTER TABLE public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_password_reset_requests_reviewed_by$;

-- product_deactivation_requests.approved_by: ON DELETE SET NULL
DO $fk_product_deactivation_requests_approved_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_deactivation_requests_approved_by_fkey'
      AND conrelid = 'public.product_deactivation_requests'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint product_deactivation_requests_approved_by_fkey nao existe em public.product_deactivation_requests — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_approved_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_approved_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_approved_by_fkey FOREIGN KEY (approved_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_product_deactivation_requests_approved_by$;

-- product_deactivation_requests.rejected_by: ON DELETE SET NULL
DO $fk_product_deactivation_requests_rejected_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_deactivation_requests_rejected_by_fkey'
      AND conrelid = 'public.product_deactivation_requests'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint product_deactivation_requests_rejected_by_fkey nao existe em public.product_deactivation_requests — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_rejected_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_rejected_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_rejected_by_fkey FOREIGN KEY (rejected_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_product_deactivation_requests_rejected_by$;

-- product_deactivation_requests.requested_by: ON DELETE SET NULL
DO $fk_product_deactivation_requests_requested_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'product_deactivation_requests_requested_by_fkey'
      AND conrelid = 'public.product_deactivation_requests'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint product_deactivation_requests_requested_by_fkey nao existe em public.product_deactivation_requests — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_requested_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_requested_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_requested_by_fkey FOREIGN KEY (requested_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_product_deactivation_requests_requested_by$;

-- user_ip_allowlist.created_by: ON DELETE SET NULL
DO $fk_user_ip_allowlist_created_by$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_ip_allowlist_created_by_fkey'
      AND conrelid = 'public.user_ip_allowlist'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint user_ip_allowlist_created_by_fkey nao existe em public.user_ip_allowlist — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'user_ip_allowlist_created_by_fkey'
        AND conrelid = 'public.user_ip_allowlist'::regclass) = 'n' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.user_ip_allowlist DROP CONSTRAINT user_ip_allowlist_created_by_fkey;
  ALTER TABLE public.user_ip_allowlist
    ADD CONSTRAINT user_ip_allowlist_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL;
END;
$fk_user_ip_allowlist_created_by$;

-- password_reset_requests.user_id: ON DELETE CASCADE
DO $fk_password_reset_requests_user_id$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'password_reset_requests_user_id_fkey'
      AND conrelid = 'public.password_reset_requests'::regclass
  ) THEN
    RAISE EXCEPTION 'Constraint password_reset_requests_user_id_fkey nao existe em public.password_reset_requests — estado mudou desde a medicao de 2026-12-02';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'password_reset_requests_user_id_fkey'
        AND conrelid = 'public.password_reset_requests'::regclass) = 'c' THEN
    RETURN; -- ja esta na acao desejada
  END IF;

  ALTER TABLE public.password_reset_requests DROP CONSTRAINT password_reset_requests_user_id_fkey;
  ALTER TABLE public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE CASCADE;
END;
$fk_password_reset_requests_user_id$;

DO $postcondition$
DECLARE
  v_no_action integer;
BEGIN
  SELECT count(*) INTO v_no_action
    FROM pg_constraint c
    JOIN pg_class tl ON tl.oid = c.conrelid
    JOIN pg_namespace nl ON nl.oid = tl.relnamespace
    JOIN pg_class tr ON tr.oid = c.confrelid
    JOIN pg_namespace nr ON nr.oid = tr.relnamespace
   WHERE c.contype = 'f' AND nr.nspname = 'auth' AND tr.relname = 'users'
     AND nl.nspname = 'public' AND c.confdeltype = 'a';

  -- Esperado: 1, a de quote_history.user_id, que fica de fora de proposito.
  IF v_no_action <> 1 THEN
    RAISE EXCEPTION
      'Pos-condicao falhou: esperava 1 FK em NO ACTION (quote_history.user_id) e encontrei %', v_no_action;
  END IF;

  IF (SELECT confdeltype FROM pg_constraint
       WHERE conname = 'orders_created_by_fkey'
         AND conrelid = 'public.orders'::regclass) <> 'n' THEN
    RAISE EXCEPTION 'Pos-condicao falhou: orders_created_by_fkey nao ficou em SET NULL — CASCADE ali apagaria pedidos';
  END IF;

  IF (SELECT confdeltype FROM pg_constraint
       WHERE conname = 'password_reset_requests_user_id_fkey'
         AND conrelid = 'public.password_reset_requests'::regclass) <> 'c' THEN
    RAISE EXCEPTION 'Pos-condicao falhou: password_reset_requests_user_id_fkey nao ficou em CASCADE';
  END IF;
END;
$postcondition$;
