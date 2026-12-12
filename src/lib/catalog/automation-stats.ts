/**
 * Métricas de automação do catálogo por fornecedor.
 *
 * Fonte: RPC `get_automation_stats(p_supplier_id)` (SECURITY INVOKER, respeita a RLS de products),
 * que devolve linhas { metric, value } — total, com/sem categoria, com/sem preço de venda, vínculos de
 * categoria e de material. Este módulo pivota as linhas e calcula os percentuais.
 */

export interface AutomationStatRow {
  metric: string;
  value: number | string | null;
}

export interface AutomationStats {
  totalProducts: number;
  withCategory: number;
  withoutCategory: number;
  withSalePrice: number;
  withoutSalePrice: number;
  categoryAssignments: number;
  materialLinks: number;
  /** % de produtos com categoria (0–100, 1 casa); null quando não há produtos. */
  categoryPct: number | null;
  /** % de produtos com preço de venda (0–100, 1 casa); null quando não há produtos. */
  salePricePct: number | null;
}

function toCount(value: unknown): number {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
}

function pctOf(part: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((part / total) * 1000) / 10;
}

/** bigint do Postgres chega como número ou string; métricas desconhecidas são ignoradas. */
export function pivotAutomationStats(
  rows: AutomationStatRow[] | null | undefined,
): AutomationStats {
  const byMetric = new Map<string, number>();
  for (const row of rows ?? []) {
    if (row && typeof row.metric === 'string') byMetric.set(row.metric, toCount(row.value));
  }
  const get = (metric: string): number => byMetric.get(metric) ?? 0;
  const totalProducts = get('total_products');
  const withCategory = get('with_category');
  const withSalePrice = get('with_sale_price');
  return {
    totalProducts,
    withCategory,
    withoutCategory: get('without_category'),
    withSalePrice,
    withoutSalePrice: get('without_sale_price'),
    categoryAssignments: get('category_assignments'),
    materialLinks: get('material_links'),
    categoryPct: pctOf(withCategory, totalProducts),
    salePricePct: pctOf(withSalePrice, totalProducts),
  };
}
