-- E6 do mapa de substituicao do Bitrix24 (docs/integracoes/BITRIX24-SUBSTITUICAO.md).
--
-- Rollback: supabase/rollbacks/20261227151000_rollback.sql
--
-- As tres tabelas abaixo guardavam a copia local do CRM do Bitrix. Nenhum codigo
-- do aplicativo le ou escreve nelas: o CRM proprio (crm_deals / crm_deal_items) e
-- o Promo Champions (quote-sync-promo-champions) assumiram o fluxo, e as edges
-- bitrix-sync / sync-quote-bitrix / quote-sync ja foram removidas.
--
-- Dois problemas resolvidos aqui:
--
-- 1. Escrita aberta. As policies "Service can manage clients/deals/sync logs"
--    foram criadas como FOR ALL com USING (true) e TO authenticated. O nome diz
--    "service", mas qualquer usuario logado podia INSERT/UPDATE/DELETE nessas
--    tabelas. `product_novelties` teve o mesmo defeito e foi corrigido em
--    20260514000000_fix_policy_idempotency_and_security.sql; aqui a escrita sai
--    de vez, porque nao ha mais fluxo que dependa dela.
--
-- 2. Congelamento. A leitura do historico fica (SELECT para authenticated), a
--    escrita passa a existir so para service_role. Nenhuma linha e apagada: a
--    conferencia de dados e a etapa E7.
--
-- Idempotente: usa IF EXISTS / IF NOT EXISTS e to_regclass.

DO $$
BEGIN
  IF to_regclass('public.bitrix_clients') IS NULL THEN
    RAISE NOTICE 'bitrix_clients ausente, nada a congelar';
    RETURN;
  END IF;

  ALTER TABLE public.bitrix_clients ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Service can manage clients" ON public.bitrix_clients;
  DROP POLICY IF EXISTS "Authenticated users can view clients" ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_admin_insert ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_admin_update ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_admin_delete ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_write_admin ON public.bitrix_clients;
  DROP POLICY IF EXISTS bitrix_clients_select_authenticated ON public.bitrix_clients;
  DROP POLICY IF EXISTS org_members_view_clients ON public.bitrix_clients;
  DROP POLICY IF EXISTS org_admins_manage_clients ON public.bitrix_clients;

  DROP POLICY IF EXISTS bitrix_clients_select_congelado ON public.bitrix_clients;
  CREATE POLICY bitrix_clients_select_congelado ON public.bitrix_clients
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS bitrix_clients_service_escreve ON public.bitrix_clients;
  CREATE POLICY bitrix_clients_service_escreve ON public.bitrix_clients
    FOR ALL TO service_role USING (true) WITH CHECK (true);
END
$$;

DO $$
BEGIN
  IF to_regclass('public.bitrix_deals') IS NULL THEN
    RAISE NOTICE 'bitrix_deals ausente, nada a congelar';
    RETURN;
  END IF;

  ALTER TABLE public.bitrix_deals ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Service can manage deals" ON public.bitrix_deals;
  DROP POLICY IF EXISTS "Authenticated users can view deals" ON public.bitrix_deals;

  DROP POLICY IF EXISTS bitrix_deals_select_congelado ON public.bitrix_deals;
  CREATE POLICY bitrix_deals_select_congelado ON public.bitrix_deals
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS bitrix_deals_service_escreve ON public.bitrix_deals;
  CREATE POLICY bitrix_deals_service_escreve ON public.bitrix_deals
    FOR ALL TO service_role USING (true) WITH CHECK (true);
END
$$;

DO $$
BEGIN
  IF to_regclass('public.bitrix_sync_logs') IS NULL THEN
    RAISE NOTICE 'bitrix_sync_logs ausente, nada a congelar';
    RETURN;
  END IF;

  ALTER TABLE public.bitrix_sync_logs ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "Service can manage sync logs" ON public.bitrix_sync_logs;
  DROP POLICY IF EXISTS "Authenticated users can view sync logs" ON public.bitrix_sync_logs;

  DROP POLICY IF EXISTS bitrix_sync_logs_select_congelado ON public.bitrix_sync_logs;
  CREATE POLICY bitrix_sync_logs_select_congelado ON public.bitrix_sync_logs
    FOR SELECT TO authenticated USING (true);
  DROP POLICY IF EXISTS bitrix_sync_logs_service_escreve ON public.bitrix_sync_logs;
  CREATE POLICY bitrix_sync_logs_service_escreve ON public.bitrix_sync_logs
    FOR ALL TO service_role USING (true) WITH CHECK (true);
END
$$;
