-- Rollback: 20261202154500_fk_auth_users_on_delete.sql
--
-- Devolve as 18 FKs para ON DELETE NO ACTION, o estado medido em producao em
-- 2026-12-02. Rodar isto traz de volta o bloqueio de exclusao de usuario: a
-- exclusao volta a falhar por violacao de chave estrangeira. So faz sentido se
-- a troca tiver quebrado algum fluxo que dependa de a exclusao falhar.
--
-- Idempotente: cada bloco so age se a acao atual nao for 'a' (NO ACTION).

DO $rb_ai_function_routing_updated_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_function_routing_updated_by_fkey'
        AND conrelid = 'public.ai_function_routing'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.ai_function_routing DROP CONSTRAINT ai_function_routing_updated_by_fkey;
  ALTER TABLE public.ai_function_routing
    ADD CONSTRAINT ai_function_routing_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_ai_function_routing_updated_by$;

DO $rb_ai_providers_created_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_providers_created_by_fkey'
        AND conrelid = 'public.ai_providers'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.ai_providers DROP CONSTRAINT ai_providers_created_by_fkey;
  ALTER TABLE public.ai_providers
    ADD CONSTRAINT ai_providers_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_ai_providers_created_by$;

DO $rb_ai_providers_updated_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_providers_updated_by_fkey'
        AND conrelid = 'public.ai_providers'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.ai_providers DROP CONSTRAINT ai_providers_updated_by_fkey;
  ALTER TABLE public.ai_providers
    ADD CONSTRAINT ai_providers_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_ai_providers_updated_by$;

DO $rb_ai_routing_decisions_user_id$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_routing_decisions_user_id_fkey'
        AND conrelid = 'public.ai_routing_decisions'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.ai_routing_decisions DROP CONSTRAINT ai_routing_decisions_user_id_fkey;
  ALTER TABLE public.ai_routing_decisions
    ADD CONSTRAINT ai_routing_decisions_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_ai_routing_decisions_user_id$;

DO $rb_ai_usage_logs_user_id$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'ai_usage_logs_user_id_fkey'
        AND conrelid = 'public.ai_usage_logs'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.ai_usage_logs DROP CONSTRAINT ai_usage_logs_user_id_fkey;
  ALTER TABLE public.ai_usage_logs
    ADD CONSTRAINT ai_usage_logs_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_ai_usage_logs_user_id$;

DO $rb_attribute_equivalences_verified_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'attribute_equivalences_verified_by_fkey'
        AND conrelid = 'public.attribute_equivalences'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.attribute_equivalences DROP CONSTRAINT attribute_equivalences_verified_by_fkey;
  ALTER TABLE public.attribute_equivalences
    ADD CONSTRAINT attribute_equivalences_verified_by_fkey FOREIGN KEY (verified_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_attribute_equivalences_verified_by$;

DO $rb_categories_created_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'categories_created_by_fkey'
        AND conrelid = 'public.categories'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.categories DROP CONSTRAINT categories_created_by_fkey;
  ALTER TABLE public.categories
    ADD CONSTRAINT categories_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_categories_created_by$;

DO $rb_categories_updated_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'categories_updated_by_fkey'
        AND conrelid = 'public.categories'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.categories DROP CONSTRAINT categories_updated_by_fkey;
  ALTER TABLE public.categories
    ADD CONSTRAINT categories_updated_by_fkey FOREIGN KEY (updated_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_categories_updated_by$;

DO $rb_geo_allowed_countries_created_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'geo_allowed_countries_created_by_fkey'
        AND conrelid = 'public.geo_allowed_countries'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.geo_allowed_countries DROP CONSTRAINT geo_allowed_countries_created_by_fkey;
  ALTER TABLE public.geo_allowed_countries
    ADD CONSTRAINT geo_allowed_countries_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_geo_allowed_countries_created_by$;

DO $rb_kit_component_enrichment_raw_imported_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'kit_component_enrichment_raw_imported_by_fkey'
        AND conrelid = 'public.kit_component_enrichment_raw'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.kit_component_enrichment_raw DROP CONSTRAINT kit_component_enrichment_raw_imported_by_fkey;
  ALTER TABLE public.kit_component_enrichment_raw
    ADD CONSTRAINT kit_component_enrichment_raw_imported_by_fkey FOREIGN KEY (imported_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_kit_component_enrichment_raw_imported_by$;

DO $rb_kit_component_padronizacao_reviewed_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'kit_component_padronizacao_reviewed_by_fkey'
        AND conrelid = 'public.kit_component_padronizacao'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.kit_component_padronizacao DROP CONSTRAINT kit_component_padronizacao_reviewed_by_fkey;
  ALTER TABLE public.kit_component_padronizacao
    ADD CONSTRAINT kit_component_padronizacao_reviewed_by_fkey FOREIGN KEY (reviewed_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_kit_component_padronizacao_reviewed_by$;

DO $rb_orders_created_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'orders_created_by_fkey'
        AND conrelid = 'public.orders'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.orders DROP CONSTRAINT orders_created_by_fkey;
  ALTER TABLE public.orders
    ADD CONSTRAINT orders_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_orders_created_by$;

DO $rb_password_reset_requests_reviewed_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'password_reset_requests_reviewed_by_fkey'
        AND conrelid = 'public.password_reset_requests'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.password_reset_requests DROP CONSTRAINT password_reset_requests_reviewed_by_fkey;
  ALTER TABLE public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_password_reset_requests_reviewed_by$;

DO $rb_product_deactivation_requests_approved_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_approved_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_approved_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_approved_by_fkey FOREIGN KEY (approved_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_product_deactivation_requests_approved_by$;

DO $rb_product_deactivation_requests_rejected_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_rejected_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_rejected_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_rejected_by_fkey FOREIGN KEY (rejected_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_product_deactivation_requests_rejected_by$;

DO $rb_product_deactivation_requests_requested_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'product_deactivation_requests_requested_by_fkey'
        AND conrelid = 'public.product_deactivation_requests'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.product_deactivation_requests DROP CONSTRAINT product_deactivation_requests_requested_by_fkey;
  ALTER TABLE public.product_deactivation_requests
    ADD CONSTRAINT product_deactivation_requests_requested_by_fkey FOREIGN KEY (requested_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_product_deactivation_requests_requested_by$;

DO $rb_user_ip_allowlist_created_by$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'user_ip_allowlist_created_by_fkey'
        AND conrelid = 'public.user_ip_allowlist'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.user_ip_allowlist DROP CONSTRAINT user_ip_allowlist_created_by_fkey;
  ALTER TABLE public.user_ip_allowlist
    ADD CONSTRAINT user_ip_allowlist_created_by_fkey FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_user_ip_allowlist_created_by$;

DO $rb_password_reset_requests_user_id$
BEGIN
  IF (SELECT confdeltype FROM pg_constraint WHERE conname = 'password_reset_requests_user_id_fkey'
        AND conrelid = 'public.password_reset_requests'::regclass) = 'a' THEN
    RETURN;
  END IF;
  ALTER TABLE public.password_reset_requests DROP CONSTRAINT password_reset_requests_user_id_fkey;
  ALTER TABLE public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE NO ACTION;
END;
$rb_password_reset_requests_user_id$;

