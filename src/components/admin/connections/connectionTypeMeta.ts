import { Database, Plug, Webhook, Workflow } from 'lucide-react';

/** Rótulo e ícone de cada tipo de conexão na visão geral. */
export const CONNECTION_TYPE_META: Record<string, { label: string; Icon: typeof Database }> = {
  supabase: { label: 'Banco', Icon: Database },
  n8n: { label: 'n8n', Icon: Workflow },
  mcp: { label: 'MCP', Icon: Plug },
  webhook_outbound: { label: 'Webhook', Icon: Webhook },
  promo_champions: { label: 'Promo Champions', Icon: Webhook },
};
