-- Rollback de 20261227151000_bitrix_tabelas_congeladas.sql
-- Restaura exatamente as policies que a migration substituiu (estado da main em 23/12/2026).
--
-- ATENCAO: isto REABRE o furo de seguranca que a migration fechou. As policies abaixo
-- ("Service can manage clients/deals/sync logs", criadas em 20251214185703) sao FOR ALL
-- SEM `TO`, portanto valem tambem para `authenticated`, com USING (true) e WITH CHECK (true):
-- qualquer usuario logado consegue INSERT/UPDATE/DELETE nas tabelas bitrix_*.
-- Só rode isto se a migration precisar ser desfeita por um motivo maior que esse risco.

DO $$
BEGIN
  IF to_regclass('public.bitrix_clients') IS NULL THEN RETURN; END IF;

  DROP POLICY IF EXISTS bitrix_clients_select_congelado ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_service_escreve ON public.bitrix_clients;

  DROP POLICY IF EXISTS org_members_view_clients ON public.bitrix_clients;
  CREATE POLICY org_members_view_clients ON public.bitrix_clients
    FOR SELECT TO authenticated USING (public.user_is_org_member(organization_id));
  DROP POLICY IF EXISTS org_admins_manage_clients ON public.bitrix_clients;
  CREATE POLICY org_admins_manage_clients ON public.bitrix_clients
    FOR ALL TO authenticated
    USING (public.is_org_owner_or_admin(organization_id))
    WITH CHECK (public.is_org_owner_or_admin(organization_id));
  DROP POLICY IF EXISTS "Authenticated users can view clients" ON public.bitrix_clients;
  CREATE POLICY "Authenticated users can view clients" ON public.bitrix_clients
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Service can manage clients" ON public.bitrix_clients;
  CREATE POLICY "Service can manage clients" ON public.bitrix_clients
    FOR ALL USING (true) WITH CHECK (true);
END
$$;

DO $$
BEGIN
  IF to_regclass('public.bitrix_deals') IS NULL THEN RETURN; END IF;

  DROP POLICY IF EXISTS bitrix_deals_select_congelado ON public.bitrix_deals;
  DROP POLICY IF EXISTS bitrix_deals_service_escreve ON public.bitrix_deals;

  DROP POLICY IF EXISTS "Authenticated users can view deals" ON public.bitrix_deals;
  CREATE POLICY "Authenticated users can view deals" ON public.bitrix_deals
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Service can manage deals" ON public.bitrix_deals;
  CREATE POLICY "Service can manage deals" ON public.bitrix_deals
    FOR ALL USING (true) WITH CHECK (true);
END
$$;

DO $$
BEGIN
  IF to_regclass('public.bitrix_sync_logs') IS NULL THEN RETURN; END IF;

  DROP POLICY IF EXISTS bitrix_sync_logs_select_congelado ON public.bitrix_sync_logs;
  DROP POLICY IF EXISTS bitrix_sync_logs_service_escreve ON public.bitrix_sync_logs;

  DROP POLICY IF EXISTS "Authenticated users can view sync logs" ON public.bitrix_sync_logs;
  CREATE POLICY "Authenticated users can view sync logs" ON public.bitrix_sync_logs
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS "Service can manage sync logs" ON public.bitrix_sync_logs;
  CREATE POLICY "Service can manage sync logs" ON public.bitrix_sync_logs
    FOR ALL USING (true) WITH CHECK (true);
END
$$;
