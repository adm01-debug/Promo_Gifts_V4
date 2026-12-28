/**
 * Indicadores de orçamento do painel. O alcance é o que a RLS de `quotes` libera.
 * Pedido não entra: quem é dono dele é o Promo Champions.
 */
import { supabase } from '@/integrations/supabase/client';
import type { SalesScope } from '@/lib/auth/visibility-scope';

const PAGE = 1000;
const IDS_PER_QUERY = 200;
const TOP_PRODUCTS = 5;
/** Enviado e ainda sem resposta. */
const WAITING_STATUSES = ['sent', 'viewed'];

export interface SalesKpis {
  monthQuotes: number;
  monthValue: number;
  waitingClient: number;
  topProducts: Array<{ name: string; quantity: number }>;
}

interface SalesKpiParams {
  scope: SalesScope;
  userId: string;
  orgId: string | null;
  now?: Date;
}

export function monthStartIso(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

export function rankProducts(
  items: ReadonlyArray<{ product_name: string | null; quantity: number | null }>,
): SalesKpis['topProducts'] {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (!item.product_name) continue;
    totals.set(item.product_name, (totals.get(item.product_name) ?? 0) + (item.quantity ?? 0));
  }
  return [...totals]
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, TOP_PRODUCTS);
}

async function fetchMonthQuotes({ scope, userId, orgId, now = new Date() }: SalesKpiParams) {
  const rows: Array<{ id: string; total: number | null }> = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase
      // rls-allow: RLS de quotes escopa por vendedor; "self" filtra também no cliente
      .from('quotes')
      .select('id, total')
      .gte('created_at', monthStartIso(now))
      .or('is_latest_version.is.null,is_latest_version.eq.true')
      .order('id')
      .range(from, from + PAGE - 1);
    if (scope === 'self') query = query.eq('seller_id', userId);
    if (orgId) query = query.eq('organization_id', orgId);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

async function countWaitingClient({ scope, userId, orgId }: SalesKpiParams) {
  let query = supabase
    // rls-allow: RLS de quotes escopa por vendedor; "self" filtra também no cliente
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .in('status', WAITING_STATUSES)
    .or('is_latest_version.is.null,is_latest_version.eq.true');
  if (scope === 'self') query = query.eq('seller_id', userId);
  if (orgId) query = query.eq('organization_id', orgId);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function fetchItems(quoteIds: string[]) {
  const items: Array<{ product_name: string | null; quantity: number | null }> = [];
  for (let start = 0; start < quoteIds.length; start += IDS_PER_QUERY) {
    const chunk = quoteIds.slice(start, start + IDS_PER_QUERY);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from('quote_items')
        .select('product_name, quantity')
        .in('quote_id', chunk)
        .order('id')
        .range(from, from + PAGE - 1);
      if (error) throw error;
      items.push(...(data ?? []));
      if ((data?.length ?? 0) < PAGE) break;
    }
  }
  return items;
}

export async function fetchSalesKpis(params: SalesKpiParams): Promise<SalesKpis> {
  const [quotes, waitingClient] = await Promise.all([
    fetchMonthQuotes(params),
    countWaitingClient(params),
  ]);
  const items = await fetchItems(quotes.map((q) => q.id));
  return {
    monthQuotes: quotes.length,
    monthValue: quotes.reduce((sum, q) => sum + (q.total ?? 0), 0),
    waitingClient,
    topProducts: rankProducts(items),
  };
}
