/** Indicadores de pedidos do painel. O alcance é o que a RLS de `orders` libera. */
import { supabase } from '@/integrations/supabase/client';
import type { SalesScope } from '@/lib/auth/visibility-scope';

const PAGE = 1000;
const IDS_PER_QUERY = 200;
const TOP_PRODUCTS = 5;

export interface SalesKpis {
  monthOrders: number;
  monthRevenue: number;
  openOrders: number;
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

async function fetchMonthOrders({ scope, userId, orgId, now = new Date() }: SalesKpiParams) {
  const rows: Array<{ id: string; total: number | null }> = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase
      // rls-allow: RLS de orders escopa por vendedor; "self" filtra também no cliente
      .from('orders')
      .select('id, total')
      .gte('created_at', monthStartIso(now))
      .or('status.is.null,status.neq.cancelled')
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

async function countOpenOrders({ scope, userId, orgId }: SalesKpiParams) {
  let query = supabase
    // rls-allow: RLS de orders escopa por vendedor; "self" filtra também no cliente
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .or('status.is.null,status.not.in.(cancelled,delivered)');
  if (scope === 'self') query = query.eq('seller_id', userId);
  if (orgId) query = query.eq('organization_id', orgId);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function fetchItems(orderIds: string[]) {
  const items: Array<{ product_name: string | null; quantity: number | null }> = [];
  for (let start = 0; start < orderIds.length; start += IDS_PER_QUERY) {
    const chunk = orderIds.slice(start, start + IDS_PER_QUERY);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from('order_items')
        .select('product_name, quantity')
        .in('order_id', chunk)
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
  const [orders, openOrders] = await Promise.all([
    fetchMonthOrders(params),
    countOpenOrders(params),
  ]);
  const items = await fetchItems(orders.map((o) => o.id));
  return {
    monthOrders: orders.length,
    monthRevenue: orders.reduce((sum, o) => sum + (o.total ?? 0), 0),
    openOrders,
    topProducts: rankProducts(items),
  };
}
