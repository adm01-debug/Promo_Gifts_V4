/**
 * Tipos e helpers do CRM interno (negócios) — substituto do Bitrix24.
 *
 * Espelha `public.crm_deals` / `public.crm_deal_items` (migration
 * 20261221120000_crm_deals_quote_sync.sql e o ciclo de vida da etapa em
 * 20261222120000_crm_deal_stage_lifecycle.sql). O negócio nasce do envio de um
 * orçamento ao CRM (`fn_sync_quote_to_crm`) e pode ser movido de etapa pelo
 * próprio funil (`fn_update_crm_deal_stage`); a leitura respeita RLS
 * (vendedor vê os próprios, admin/coord/supervisor veem todos).
 */

export type CrmDealStage =
  'lost' | 'negotiation' | 'new' | 'proposal_sent' | 'qualified' | 'won';

export type CrmDealStatus = 'lost' | 'open' | 'won';

/**
 * Quem define a etapa do negócio neste momento: o status do orçamento
 * (`quote`, automático) ou uma pessoa movendo o negócio no funil (`manual`).
 * A etapa manual é preservada enquanto o orçamento estiver aberto; quando o
 * orçamento fecha (aprovado/recusado) o fechamento prevalece.
 */
export type CrmDealStageSource = 'manual' | 'quote';

export interface CrmDeal {
  id: string;
  /** Null quando o negócio foi aberto direto no CRM (avulso, `source = 'manual'`). */
  quote_id: string | null;
  deal_number: number | null;
  organization_id: string | null;
  title: string;
  stage: CrmDealStage;
  status: CrmDealStatus;
  amount: number;
  currency: string;
  quote_number: string | null;
  client_id: string | null;
  contact_id: string | null;
  client_name: string | null;
  client_company: string | null;
  client_email: string | null;
  client_phone: string | null;
  seller_id: string | null;
  pdf_url: string | null;
  source: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  last_synced_at: string;
  closed_at: string | null;
  stage_source: CrmDealStageSource;
}

export interface CrmDealItem {
  id: string;
  deal_id: string;
  quote_item_id: string | null;
  product_id: string | null;
  product_sku: string | null;
  product_name: string;
  color_name: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  created_at: string;
}

export const CRM_DEAL_STAGE_ORDER: readonly CrmDealStage[] = [
  'new',
  'qualified',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
];

export const CRM_DEAL_STAGE_LABELS: Record<CrmDealStage, string> = {
  new: 'Novo',
  qualified: 'Qualificado',
  proposal_sent: 'Proposta enviada',
  negotiation: 'Em negociação',
  won: 'Ganho',
  lost: 'Perdido',
};

export const CRM_DEAL_STAGE_BADGE_CLASS: Record<CrmDealStage, string> = {
  new: 'border-blue-200 bg-blue-50 text-blue-700',
  qualified: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  proposal_sent: 'border-violet-200 bg-violet-50 text-violet-700',
  negotiation: 'border-amber-200 bg-amber-50 text-amber-700',
  won: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  lost: 'border-rose-200 bg-rose-50 text-rose-700',
};

export const CRM_DEAL_STATUS_LABELS: Record<CrmDealStatus, string> = {
  open: 'Em aberto',
  won: 'Ganho',
  lost: 'Perdido',
};

export const CRM_DEAL_SOURCE_LABELS: Record<string, string> = {
  promo_gifts: 'Promo Gifts',
};

export function isCrmDealStage(value: string | null | undefined): value is CrmDealStage {
  return !!value && CRM_DEAL_STAGE_ORDER.some((stage) => stage === value);
}

export function getCrmDealStageLabel(stage: string | null | undefined): string {
  if (isCrmDealStage(stage)) return CRM_DEAL_STAGE_LABELS[stage];
  return 'Etapa desconhecida';
}

export const CRM_DEAL_STAGE_SOURCE_LABELS: Record<CrmDealStageSource, string> = {
  quote: 'Automática (orçamento)',
  manual: 'Manual (funil)',
};

export function getCrmDealStageSourceLabel(
  source: string | null | undefined,
): string {
  if (source === 'quote' || source === 'manual') {
    return CRM_DEAL_STAGE_SOURCE_LABELS[source];
  }
  return 'Automática (orçamento)';
}

/**
 * Status derivado da etapa do funil — mesma regra da RPC
 * `fn_update_crm_deal_stage`: ganho/perdido fecham, o resto fica aberto.
 */
export function getCrmDealStatusForStage(stage: CrmDealStage): CrmDealStatus {
  if (stage === 'won') return 'won';
  if (stage === 'lost') return 'lost';
  return 'open';
}

export function getCrmDealStatusLabel(status: string | null | undefined): string {
  if (status === 'open' || status === 'won' || status === 'lost') {
    return CRM_DEAL_STATUS_LABELS[status];
  }
  return 'Status desconhecido';
}

export function getCrmDealStageBadgeClass(stage: string | null | undefined): string {
  if (isCrmDealStage(stage)) return CRM_DEAL_STAGE_BADGE_CLASS[stage];
  return 'border-border bg-muted text-muted-foreground';
}

/** Número legível do negócio: `NEG-00001` (fallback quando a sequence ainda não gravou). */
export function formatCrmDealNumber(deal: Pick<CrmDeal, 'deal_number'>): string {
  const raw = deal.deal_number;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 'NEG-—';
  return `NEG-${String(Math.trunc(n)).padStart(5, '0')}`;
}

/** Nome do cliente com fallbacks: empresa → nome → e-mail → telefone. */
export function getCrmDealClientLabel(
  deal: Pick<CrmDeal, 'client_company' | 'client_email' | 'client_name' | 'client_phone'>,
): string {
  const company = deal.client_company?.trim();
  const name = deal.client_name?.trim();
  if (company && name && company !== name) return `${company} — ${name}`;
  if (company) return company;
  if (name) return name;
  if (deal.client_email?.trim()) return deal.client_email.trim();
  if (deal.client_phone?.trim()) return deal.client_phone.trim();
  return 'Cliente não informado';
}

export function getCrmDealSourceLabel(deal: Pick<CrmDeal, 'source'>): string {
  const source = deal.source?.trim();
  if (!source) return 'Promo Gifts';
  return CRM_DEAL_SOURCE_LABELS[source] ?? source;
}

/** Amount pode chegar como string (numeric do Postgres em alguns drivers). */
export function toDealAmount(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export interface CrmDealsSummary {
  total: number;
  openCount: number;
  wonCount: number;
  lostCount: number;
  openAmount: number;
  wonAmount: number;
}

export function summarizeCrmDeals(deals: readonly CrmDeal[]): CrmDealsSummary {
  const summary: CrmDealsSummary = {
    total: deals.length,
    openCount: 0,
    wonCount: 0,
    lostCount: 0,
    openAmount: 0,
    wonAmount: 0,
  };

  for (const deal of deals) {
    const amount = toDealAmount(deal.amount);
    if (deal.status === 'won') {
      summary.wonCount += 1;
      summary.wonAmount += amount;
    } else if (deal.status === 'lost') {
      summary.lostCount += 1;
    } else {
      summary.openCount += 1;
      summary.openAmount += amount;
    }
  }

  return summary;
}

export function matchesCrmDealSearch(deal: CrmDeal, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    formatCrmDealNumber(deal),
    deal.title,
    deal.client_company,
    deal.client_name,
    deal.client_email,
    deal.client_phone,
    deal.quote_number,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}