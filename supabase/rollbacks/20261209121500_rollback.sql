-- Rollback: 20261209121500_seguranca_orfaos_hardening_grants_gatilhos
-- Nenhum dado é tocado. Reverte na ordem inversa.

-- 4. Remove os gatilhos created_by
DROP TRIGGER IF EXISTS trg_owner__external_connections__created_by ON public.external_connections;
DROP TRIGGER IF EXISTS trg_owner__outbound_webhooks__created_by ON public.outbound_webhooks;
DROP TRIGGER IF EXISTS trg_owner__inbound_webhook_endpoints__created_by ON public.inbound_webhook_endpoints;
DROP TRIGGER IF EXISTS trg_owner__mcp_api_keys__created_by ON public.mcp_api_keys;

-- 3. Remove o cron do snapshot (as duas funções ficam com o jobname corrigido, que só melhora o score)
DO $rb$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'snapshot-hardening-daily';
END $rb$;

-- 2. Devolve o EXECUTE de is_org_member ao estado anterior (authenticated, como no baseline)
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid, uuid) TO authenticated;

-- 1. Devolve o EXECUTE de deactivate_products ao estado anterior (PUBLIC/anon/authenticated)
GRANT EXECUTE ON FUNCTION public.deactivate_products(uuid[]) TO PUBLIC, anon, authenticated;
