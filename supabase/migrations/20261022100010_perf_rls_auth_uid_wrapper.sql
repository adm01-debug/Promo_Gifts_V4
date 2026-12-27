-- ADV-PERF-001 (bootstrap idempotente): aplica so as policies cujo objeto existe.
-- A versao original abria transacao unica e abortava na primeira tabela ausente
-- (as _archive_*/_bkp_* de 20260626 nunca existiram neste banco vivo), deixando
-- as 447 policies sem o wrapper (SELECT auth.uid()). Aqui: skip do que nao existe
-- no mesmo schema public e no-op quando a expressao ja esta no formato canonico.
BEGIN;

DO $w$
BEGIN
  IF to_regclass('public."_archive_product_ai_20260626"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_archive_product_ai_20260626' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_archive_product_ai_20260626"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_archive_product_seo_20260626"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_archive_product_seo_20260626' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_archive_product_seo_20260626"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_archive_supplier_price_tiers_20260626"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_archive_supplier_price_tiers_20260626' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_archive_supplier_price_tiers_20260626"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_bkp_kcvs_pre_normalize_20260624"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_bkp_kcvs_pre_normalize_20260624' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_bkp_kcvs_pre_normalize_20260624"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_bkp_kit_color_from_name_20260624"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_bkp_kit_color_from_name_20260624' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_bkp_kit_color_from_name_20260624"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_bkp_kit_packing_type_20260624"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_bkp_kit_packing_type_20260624' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_bkp_kit_packing_type_20260624"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_bkp_kit_pkg_material_20260624"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_bkp_kit_pkg_material_20260624' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_bkp_kit_pkg_material_20260624"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."_qa_pct_results"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='_qa_pct_results' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."_qa_pct_results"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."access_blocked_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='access_blocked_log' AND policyname='access_blocked_log_admin_insert')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "access_blocked_log_admin_insert" ON public."access_blocked_log"
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."access_blocked_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='access_blocked_log' AND policyname='access_blocked_log_admin_read')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "access_blocked_log_admin_read" ON public."access_blocked_log"
  USING (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."access_security_settings"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='access_security_settings' AND policyname='Admins e Devs podem atualizar configurações de segurança')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins e Devs podem atualizar configurações de segurança" ON public."access_security_settings"
  USING ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'dev'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'dev'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."access_security_settings"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='access_security_settings' AND policyname='Admins e Devs podem visualizar configurações de segurança')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins e Devs podem visualizar configurações de segurança" ON public."access_security_settings"
  USING ((has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'dev'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."admin_audit_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admin_audit_log' AND policyname='Admins or above can insert audit entries')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins or above can insert audit entries" ON public."admin_audit_log"
  WITH CHECK ((is_admin_or_above((SELECT auth.uid())) AND (user_id = (SELECT auth.uid()))))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."admin_audit_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admin_audit_log' AND policyname='Devs can read audit logs')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Devs can read audit logs" ON public."admin_audit_log"
  USING (can_view_audit_logs((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."admin_settings"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admin_settings' AND policyname='Admins can insert admin_settings')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins can insert admin_settings" ON public."admin_settings"
  WITH CHECK (has_role((SELECT auth.uid()), 'admin'::app_role))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."admin_settings"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admin_settings' AND policyname='Admins can update admin_settings')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins can update admin_settings" ON public."admin_settings"
  USING (has_role((SELECT auth.uid()), 'admin'::app_role))
  WITH CHECK (has_role((SELECT auth.uid()), 'admin'::app_role))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."admin_settings"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admin_settings' AND policyname='Admins can view admin_settings')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins can view admin_settings" ON public."admin_settings"
  USING (has_role((SELECT auth.uid()), 'admin'::app_role))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_enrichment_queue"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_enrichment_queue' AND policyname='ai_queue_select_dynamic')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_queue_select_dynamic" ON public."ai_enrichment_queue"
  USING ((is_admin_or_above((SELECT auth.uid())) OR (organization_id IN (
    SELECT user_organizations.organization_id
    FROM user_organizations
    WHERE (user_organizations.user_id = (SELECT auth.uid()))
  ))))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_routing_decisions"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_routing_decisions' AND policyname='ai_routing_decisions_dev_read')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_routing_decisions_dev_read" ON public."ai_routing_decisions"
  USING ((is_dev() OR has_role((SELECT auth.uid()), 'supervisor'::app_role) OR has_role((SELECT auth.uid()), 'admin'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_events"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_events' AND policyname='Users can insert their own usage events')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users can insert their own usage events" ON public."ai_usage_events"
  WITH CHECK (((SELECT auth.uid()) = user_id))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_events"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_events' AND policyname='Users can view their own usage events')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users can view their own usage events" ON public."ai_usage_events"
  USING ((((SELECT auth.uid()) = user_id) OR has_role((SELECT auth.uid()), 'admin'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_logs"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_logs' AND policyname='ai_usage_logs_user_own')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_usage_logs_user_own" ON public."ai_usage_logs"
  USING ((is_dev() OR has_role((SELECT auth.uid()), 'admin'::app_role) OR has_role((SELECT auth.uid()), 'supervisor'::app_role) OR (user_id = (SELECT auth.uid()))))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_quotas"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_quotas' AND policyname='ai_usage_quotas_admin_delete')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_usage_quotas_admin_delete" ON public."ai_usage_quotas"
  USING ((is_dev() OR has_role((SELECT auth.uid()), 'admin'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_quotas"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_quotas' AND policyname='ai_usage_quotas_admin_insert')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_usage_quotas_admin_insert" ON public."ai_usage_quotas"
  WITH CHECK ((is_dev() OR has_role((SELECT auth.uid()), 'admin'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_quotas"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_quotas' AND policyname='ai_usage_quotas_admin_update')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_usage_quotas_admin_update" ON public."ai_usage_quotas"
  USING ((is_dev() OR has_role((SELECT auth.uid()), 'admin'::app_role)))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."ai_usage_quotas"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='ai_usage_quotas' AND policyname='ai_usage_quotas_read_authenticated')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ai_usage_quotas_read_authenticated" ON public."ai_usage_quotas"
  USING (((SELECT auth.uid()) IS NOT NULL))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."analytics_events"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='analytics_events' AND policyname='ae_delete_dev')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ae_delete_dev" ON public."analytics_events"
  USING (is_dev((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."analytics_events"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='analytics_events' AND policyname='ae_insert_self_or_anon')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ae_insert_self_or_anon" ON public."analytics_events"
  WITH CHECK (((user_id IS NULL) OR (user_id = (SELECT auth.uid()))))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."analytics_events"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='analytics_events' AND policyname='ae_select_own_or_coord')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "ae_select_own_or_coord" ON public."analytics_events"
  USING (((user_id = (SELECT auth.uid())) OR is_coord_or_above((SELECT auth.uid()))))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."anon_catalog_grant_audit_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='anon_catalog_grant_audit_log' AND policyname='anon_catalog_grant_audit_log_admin_read')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "anon_catalog_grant_audit_log_admin_read" ON public."anon_catalog_grant_audit_log"
  USING (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."art_file_attachments"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='art_file_attachments' AND policyname='Users delete own art files')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users delete own art files" ON public."art_file_attachments"
  USING ((user_id = (SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."art_file_attachments"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='art_file_attachments' AND policyname='Users insert own art files')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users insert own art files" ON public."art_file_attachments"
  WITH CHECK ((user_id = (SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."art_file_attachments"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='art_file_attachments' AND policyname='Users update own art files')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users update own art files" ON public."art_file_attachments"
  USING ((user_id = (SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."art_file_attachments"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='art_file_attachments' AND policyname='Users view own art files')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Users view own art files" ON public."art_file_attachments"
  USING ((user_id = (SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_definitions"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_definitions' AND policyname='attribute_definitions_delete_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_definitions_delete_policy" ON public."attribute_definitions"
  USING ((organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_definitions"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_definitions' AND policyname='attribute_definitions_insert_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_definitions_insert_policy" ON public."attribute_definitions"
  WITH CHECK ((organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_definitions"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_definitions' AND policyname='attribute_definitions_select_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_definitions_select_policy" ON public."attribute_definitions"
  USING ((organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_definitions"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_definitions' AND policyname='attribute_definitions_update_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_definitions_update_policy" ON public."attribute_definitions"
  USING ((organization_id IN (
    SELECT attribute_definitions.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_groups"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_groups' AND policyname='attribute_groups_delete_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_groups_delete_policy" ON public."attribute_groups"
  USING ((organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_groups"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_groups' AND policyname='attribute_groups_insert_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_groups_insert_policy" ON public."attribute_groups"
  WITH CHECK ((organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_groups"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_groups' AND policyname='attribute_groups_select_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_groups_select_policy" ON public."attribute_groups"
  USING ((organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."attribute_groups"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='attribute_groups' AND policyname='attribute_groups_update_policy')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "attribute_groups_update_policy" ON public."attribute_groups"
  USING ((organization_id IN (
    SELECT attribute_groups.organization_id
    FROM profiles
    WHERE (profiles.id = (SELECT auth.uid()))
  )))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."audit_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_log' AND policyname='audit_log_insert_self')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "audit_log_insert_self" ON public."audit_log"
  WITH CHECK (((SELECT auth.uid()) = user_id))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."audit_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_log' AND policyname='audit_log_select_dev')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "audit_log_select_dev" ON public."audit_log"
  USING (can_view_audit_logs((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."audit_log_gravacao"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_log_gravacao' AND policyname='audit_log_gravacao_select_supervisor_or_above')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "audit_log_gravacao_select_supervisor_or_above" ON public."audit_log_gravacao"
  USING (is_supervisor_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."auto_tag_rules"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='auto_tag_rules' AND policyname='atr_admin_insert')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "atr_admin_insert" ON public."auto_tag_rules"
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."auto_tag_rules"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='auto_tag_rules' AND policyname='atr_admin_update')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "atr_admin_update" ON public."auto_tag_rules"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."auto_tag_rules"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='auto_tag_rules' AND policyname='atr_dev_delete')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "atr_dev_delete" ON public."auto_tag_rules"
  USING (is_dev((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."backup_produto_ramo_atividade_20260625"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='backup_produto_ramo_atividade_20260625' AND policyname='admin_only')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "admin_only" ON public."backup_produto_ramo_atividade_20260625"
  USING (is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

DO $w$
BEGIN
  IF to_regclass('public."bot_detection_log"') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='bot_detection_log' AND policyname='Admins can read bot log')
  THEN RETURN; END IF;
  EXECUTE $q$ALTER POLICY "Admins can read bot log" ON public."bot_detection_log"
  USING (is_admin_or_above((SELECT auth.uid())))$q$;
END $w$;

COMMIT;
