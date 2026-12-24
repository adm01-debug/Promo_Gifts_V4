import { Database, Briefcase, Trophy, Workflow, Plug } from 'lucide-react';

/**
 * Contrato canônico de chaves esperadas por feature.
 * Espelha `ALLOWED_SECRETS` em supabase/functions/secrets-manager/index.ts.
 *
 * Extraído de `KeysValidationTab.tsx` para manter o componente abaixo do
 * limite de 500 linhas do gate de tamanho de arquivo.
 */
export type Severity = 'optional' | 'recommended' | 'required';

export type ExpectedKey = {
  name: string;
  severity: Severity;
  /** O que quebra se faltar. */
  impact: string;
};

export type FeatureGroup = {
  id: string;
  label: string;
  description: string;
  Icon: typeof Database;
  /** Áreas da UI que dependem deste grupo. */
  uiSurfaces: string[];
  keys: ExpectedKey[];
};

/**
 * Contrato canônico de chaves esperadas por feature.
 * Espelha `ALLOWED_SECRETS` em supabase/functions/secrets-manager/index.ts.
 */
export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: 'catalog',
    label: 'Catálogo Promobrind',
    description: 'Banco externo que alimenta toda a listagem de produtos, variantes e imagens.',
    Icon: Database,
    uiSurfaces: ['/catalogo', '/produto/:slug', 'Kit Maker', 'Comparador', 'Busca semântica'],
    keys: [
      {
        name: 'EXTERNAL_PROMOBRIND_URL',
        severity: 'required',
        impact: 'Sem URL, a edge function external-db-bridge não conecta — catálogo fica vazio.',
      },
      {
        name: 'EXTERNAL_PROMOBRIND_SERVICE_ROLE_KEY',
        severity: 'required',
        impact: 'Sem service role, queries falham com 401 — produtos/variantes não carregam.',
      },
      {
        name: 'EXTERNAL_PROMOBRIND_ANON_KEY',
        severity: 'recommended',
        impact: 'Necessária apenas se usarmos o client público no futuro — hoje é fallback.',
      },
    ],
  },
  {
    id: 'crm',
    label: 'CRM Promobrind',
    description: 'Banco externo para empresas, contatos e sincronização de orçamentos.',
    Icon: Database,
    uiSurfaces: ['Seletor de empresa', 'Orçamentos', '/orcamentos/novo', '/admin/empresas'],
    keys: [
      {
        name: 'EXTERNAL_CRM_URL',
        severity: 'required',
        impact: 'Sem URL, o seletor de empresas e a sync de orçamentos param.',
      },
      {
        name: 'EXTERNAL_CRM_SERVICE_ROLE_KEY',
        severity: 'required',
        impact: 'Sem service role, leituras protegidas (companies, contatos) retornam 401.',
      },
      {
        name: 'EXTERNAL_CRM_ANON_KEY',
        severity: 'recommended',
        impact: 'Reservada para fluxos públicos. Hoje opcional.',
      },
    ],
  },
  {
    id: 'bitrix24',
    label: 'Bitrix24',
    description: 'Integração CRM Bitrix24 (sync de orçamentos, deals e contatos).',
    Icon: Briefcase,
    uiSurfaces: ['Sync de orçamentos → Bitrix24', '/admin/conexoes › Bitrix24'],
    keys: [
      {
        name: 'BITRIX24_WEBHOOK_URL',
        severity: 'required',
        impact: 'Sem webhook, nenhum payload é entregue ao Bitrix24.',
      },
      {
        name: 'BITRIX24_DOMAIN',
        severity: 'required',
        impact: 'Necessário para construir URLs e validar tenant.',
      },
      {
        name: 'BITRIX24_USER_ID',
        severity: 'required',
        impact: 'Identifica o usuário-bot que cria os registros.',
      },
      {
        name: 'BITRIX24_TOKEN',
        severity: 'required',
        impact: 'Token de autenticação do webhook Bitrix24.',
      },
    ],
  },
  {
    id: 'promo_champions',
    label: 'Promo Champions',
    description: 'CRM interno (sucessor do Bitrix24) que recebe orçamentos, itens e gravações.',
    Icon: Trophy,
    uiSurfaces: ['Enviar ao CRM', '/admin/conexoes › Promo Champions'],
    keys: [
      {
        name: 'PROMO_CHAMPIONS_QUOTE_WEBHOOK_URL',
        severity: 'optional',
        impact: 'Sem URL configurada, usa o endereço público do projeto atual do Promo Champions.',
      },
      {
        name: 'QUOTE_SYNC_API_KEY',
        severity: 'required',
        impact: 'Sem a chave, o quote-sync-promo-champions responde 503 e o Champions rejeita com 401.',
      },
    ],
  },
  {
    id: 'n8n',
    label: 'n8n (Automação)',
    description: 'Disparos automatizados, webhooks de workflows e jobs agendados via n8n.',
    Icon: Workflow,
    uiSurfaces: ['/admin/conexoes › n8n', 'Workflows automáticos pós-orçamento'],
    keys: [
      {
        name: 'N8N_BASE_URL',
        severity: 'required',
        impact: 'Sem URL base, nenhum workflow n8n é disparado.',
      },
      {
        name: 'N8N_API_KEY',
        severity: 'required',
        impact: 'Sem API key, todas as chamadas ao n8n retornam 401.',
      },
    ],
  },
  {
    id: 'mcp',
    label: 'MCP (Claude/IA)',
    description: 'Canal seguro para o assistente do Lovable consumir recursos do projeto.',
    Icon: Plug,
    uiSurfaces: ['/admin/conexoes › MCP', 'Integração com Claude Desktop'],
    keys: [
      {
        name: 'MCP_SHARED_SECRET',
        severity: 'recommended',
        impact: 'Necessário apenas se MCP estiver ativado. Sem ele, o canal é rejeitado.',
      },
    ],
  },
];

