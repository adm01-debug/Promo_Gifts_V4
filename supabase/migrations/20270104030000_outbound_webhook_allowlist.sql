-- Destinos de saída permitidos para o webhook-dispatcher.
--
-- Antes: os destinos eram classificados pela allowlist de CDN de imagem
-- (_shared/url-allowlist.ts), o que barrava qualquer cliente real — nenhum
-- webhook de saída jamais sairia em modo de bloqueio.
--
-- Também permite declarar um destino em observação: o job vai até o fim e o
-- resultado é gravado em webhook_deliveries como allowlist_would_block, sem
-- entregar o evento (para não vazar payload) e sem poluir o disjuntor.
--
-- Rollback: supabase/rollbacks/20270104030000_rollback.sql
--
-- Regras de negócio:
--   * Sem linha em outbound_webhook_allowed_hosts o destino é bloqueado. Não
--     há curinga: liberar um host por vez, decidido por admin.
--   * mode = 'enforce' bloqueia; mode = 'observe' executa a entrega mas marca.
--   * Só admin cadastra; o registro fica auditável em webhook_deliveries.

CREATE TABLE IF NOT EXISTS public.outbound_webhook_allowed_hosts (
  host text PRIMARY KEY,
  mode text NOT NULL DEFAULT 'enforce',
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT outbound_webhook_allowed_hosts_host_lower CHECK (host = lower(host)),
  CONSTRAINT outbound_webhook_allowed_hosts_mode CHECK (mode IN ('enforce', 'observe'))
);

COMMENT ON TABLE public.outbound_webhook_allowed_hosts IS
  'Destinos de saída liberados para o webhook-dispatcher, por hostname. Sem linha = bloqueado.';
COMMENT ON COLUMN public.outbound_webhook_allowed_hosts.mode IS
  'enforce = bloqueia o que não estiver na lista; observe = entrega e registra allowlist_would_block para calibragem.';

DROP TRIGGER IF EXISTS trg_outbound_webhook_allowed_hosts_updated_at ON public.outbound_webhook_allowed_hosts;
CREATE TRIGGER trg_outbound_webhook_allowed_hosts_updated_at
BEFORE UPDATE ON public.outbound_webhook_allowed_hosts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.outbound_webhook_allowed_hosts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS outbound_webhook_allowed_hosts_admin_select ON public.outbound_webhook_allowed_hosts;
CREATE POLICY outbound_webhook_allowed_hosts_admin_select ON public.outbound_webhook_allowed_hosts
FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS outbound_webhook_allowed_hosts_admin_insert ON public.outbound_webhook_allowed_hosts;
CREATE POLICY outbound_webhook_allowed_hosts_admin_insert ON public.outbound_webhook_allowed_hosts
FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS outbound_webhook_allowed_hosts_admin_update ON public.outbound_webhook_allowed_hosts;
CREATE POLICY outbound_webhook_allowed_hosts_admin_update ON public.outbound_webhook_allowed_hosts
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS outbound_webhook_allowed_hosts_admin_delete ON public.outbound_webhook_allowed_hosts;
CREATE POLICY outbound_webhook_allowed_hosts_admin_delete ON public.outbound_webhook_allowed_hosts
FOR DELETE TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.outbound_webhook_allowed_hosts TO authenticated;
GRANT ALL ON public.outbound_webhook_allowed_hosts TO service_role;
REVOKE ALL ON public.outbound_webhook_allowed_hosts FROM anon;

-- Semeadura: hosts de catálogo já liberados pela allowlist de CDN. Os webhooks
-- de saída reais do cliente continuam de fora até um admin liberar — o
-- dispatcher registra o bloqueio com o host, que é a instrução para liberar.
INSERT INTO public.outbound_webhook_allowed_hosts (host, mode, note)
SELECT h, 'enforce', 'semeado da allowlist de CDN (_shared/url-allowlist.ts)'
FROM unnest(ARRAY[
  'imagedelivery.net',
  'cdn.xbzbrindes.com.br',
  'www.xbzbrindes.com.br',
  'xbzbrindes.com.br',
  'www.spotgifts.com.br',
  'spotgifts.com.br',
  'cdndeprodutos.azureedge.net',
  's.asiaimport.com.br',
  'asiaimport.com.br',
  'www.88brindes.com.br',
  '88brindes.com.br'
]) AS h
ON CONFLICT (host) DO NOTHING;