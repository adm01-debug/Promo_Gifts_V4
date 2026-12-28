/**
 * Hook para histórico de estoque e inteligência de produto (fornecedor).
 * Consome: stock_daily_summary, mv_stock_velocity, mv_product_intelligence
 * via external-db-bridge no banco externo.
 */
import { dbInvoke } from '@/lib/db/postgrest';
import { useQuery } from '@tanstack/react-query';
import { logger } from '@/lib/logger';
import { dbQueryRetry } from '@/lib/db-retry';
import { createProductBatchLoader } from './productBatchLoader';

// ---------- Types ----------

export interface StockDailySummary {
  id: number;
  variant_supplier_source_id: string;
  supplier_id: string;
  supplier_branch_id: string | null;
  variant_id: string;
  product_id: string;
  summary_date: string;
  stock_open: number;
  stock_close: number;
  stock_min: number;
  stock_max: number;
  net_change: number;
  units_depleted: number;
  units_restocked: number;
  restock_detected: boolean;
  restock_quantity: number;
  restock_count: number;
  // Custo de fornecedor NÃO vem mais por esta leitura: a migration
  // 20261207012000 revogou o SELECT de cost_price_* para `authenticated`.
  // Supervisor+ recebe a série de custo por `fn_stock_cost_history`
  // (useStockCostHistory). Opcionais só para não quebrar fixtures antigas.
  cost_price_open?: number | null;
  cost_price_close?: number | null;
  price_changed?: boolean;
  sync_count: number;
}

/**
 * Colunas que `authenticated` pode ler em `stock_daily_summary` depois da
 * migration 20261207012000. Sem este `select` explícito o `dbInvoke` manda
 * `select=*` (src/lib/db/postgrest.ts:420) e a leitura passa a responder 42501.
 */
const STOCK_DAILY_SUMMARY_COLS =
  'id, variant_supplier_source_id, supplier_id, supplier_branch_id, variant_id, ' +
  'product_id, summary_date, stock_open, stock_close, stock_min, stock_max, ' +
  'net_change, units_depleted, units_restocked, restock_detected, ' +
  'restock_quantity, restock_count, sync_count';

export interface StockVelocity {
  variant_supplier_source_id: string;
  supplier_id: string;
  product_id: string;
  variant_id: string;
  current_stock: number;
  avg_daily_depletion_7d: number;
  avg_daily_depletion_30d: number;
  avg_daily_depletion_90d: number;
  velocity_trend: number;
  days_to_stockout: number | null;
  total_depleted_7d: number;
  total_depleted_30d: number;
  total_depleted_90d: number;
  total_restocked_30d: number;
  restock_events_30d: number;
  avg_days_between_restocks: number | null;
  price_changes_30d: number;
  active_days_7d: number;
  active_days_30d: number;
  active_days_90d: number;
}

export interface ProductIntelligenceData {
  product_id: string;
  supplier_count: number;
  total_current_stock: number;
  total_depleted_7d: number;
  total_depleted_30d: number;
  total_depleted_90d: number;
  total_restocked_30d: number;
  avg_velocity_7d: number;
  avg_velocity_30d: number;
  max_velocity_trend: number;
  min_days_to_stockout: number | null;
  turnover_score: number;
  abc_classification: 'A' | 'B' | 'C';
  is_hot_product: boolean;
  is_stockout_risk: boolean;
  is_stagnant: boolean;
  is_negotiation_opportunity: boolean;
  has_frequent_restock: boolean;
}

// ---------- Hooks ----------

/**
 * Busca o histórico diário de estoque de um produto.
 */
export function useStockDailySummary(productId: string | undefined, days = 90) {
  return useQuery({
    queryKey: ['stock-daily-summary', productId, days],
    queryFn: async (): Promise<StockDailySummary[]> => {
      if (!productId) return [];

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const cutoffStr = [
        cutoff.getFullYear(),
        String(cutoff.getMonth() + 1).padStart(2, '0'),
        String(cutoff.getDate()).padStart(2, '0'),
      ].join('-');

      const PAGE_SIZE = 1000;
      const records: StockDailySummary[] = [];
      let offset = 0;
      while (true) {
        const result = await dbInvoke<StockDailySummary>({
          table: 'stock_daily_summary',
          operation: 'select',
          select: STOCK_DAILY_SUMMARY_COLS,
          filters: { product_id: productId, summary_date: { op: 'gte', value: cutoffStr } },
          limit: PAGE_SIZE,
          offset,
          orderBy: { column: 'summary_date', ascending: true },
          secondaryOrderBy: { column: 'id', ascending: true },
        });
        const page = result.records || [];
        records.push(...page);
        if (page.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      return records;
    },
    enabled: !!productId,
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * Busca métricas de velocidade de estoque de um produto.
 */
// Os cards do catálogo pedem estes dados um a um; o loader junta os pedidos do mesmo
// instante em uma consulta só.
const loadStockVelocity = createProductBatchLoader<StockVelocity>(
  (q) => dbInvoke({ table: 'mv_stock_velocity', operation: 'select', ...q }),
  50,
);
const loadProductIntelligence = createProductBatchLoader<ProductIntelligenceData>(
  (q) => dbInvoke({ table: 'mv_product_intelligence', operation: 'select', ...q }),
  1,
);

export function useStockVelocity(productId: string | undefined) {
  return useQuery({
    queryKey: ['stock-velocity', productId],
    queryFn: async (): Promise<StockVelocity[]> => {
      if (!productId) return [];

      try {
        return await loadStockVelocity(productId);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('not been populated') || msg.includes('não mapeada')) {
          logger.warn('[StockVelocity] MV not populated yet, returning empty');
          return [];
        }
        throw err;
      }
    },
    enabled: !!productId,
    staleTime: 30 * 60 * 1000,
    // FIX 2026-07-17: 'not been populated' era a UNICA parada. Um 403
    // (permission denied) nao casa e era retentado 3x — com ~96 produtos x 2
    // hooks isso gerou ~768 requests condenados. dbQueryRetry so retenta
    // falha transitoria (rede/timeout/5xx).
    retry: dbQueryRetry,
  });
}

/**
 * Busca inteligência agregada de um produto.
 */
export function useProductIntelligenceData(productId: string | undefined) {
  return useQuery({
    queryKey: ['product-intelligence-data', productId],
    queryFn: async (): Promise<ProductIntelligenceData | null> => {
      if (!productId) return null;

      try {
        return (await loadProductIntelligence(productId))[0] ?? null;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('not been populated') || msg.includes('não mapeada')) {
          return null;
        }
        throw err;
      }
    },
    enabled: !!productId,
    staleTime: 30 * 60 * 1000,
    // FIX 2026-07-17: 'not been populated' era a UNICA parada. Um 403
    // (permission denied) nao casa e era retentado 3x — com ~96 produtos x 2
    // hooks isso gerou ~768 requests condenados. dbQueryRetry so retenta
    // falha transitoria (rede/timeout/5xx).
    retry: dbQueryRetry,
  });
}

// ---------- Helpers ----------

export type IntelligenceFlag =
  | 'class-a'
  | 'frequent-restock'
  | 'hot-product'
  | 'negotiation-opportunity'
  | 'stagnant'
  | 'stockout-risk';

export function getActiveFlags(data: ProductIntelligenceData | null): IntelligenceFlag[] {
  if (!data) return [];
  const flags: IntelligenceFlag[] = [];
  if (data.is_hot_product) flags.push('hot-product');
  if (data.is_stockout_risk) flags.push('stockout-risk');
  if (data.is_stagnant) flags.push('stagnant');
  if (data.is_negotiation_opportunity) flags.push('negotiation-opportunity');
  if (data.has_frequent_restock) flags.push('frequent-restock');
  if (data.abc_classification === 'A') flags.push('class-a');
  return flags;
}

/**
 * Agrega stock_daily_summary por data (soma de todos os fornecedores).
 * Opcionalmente filtra por supplier_id.
 */
export function aggregateDailySummaryByDate(summaries: StockDailySummary[], supplierId?: string) {
  const filtered = supplierId ? summaries.filter((s) => s.supplier_id === supplierId) : summaries;
  const map = new Map<
    string,
    {
      date: string;
      stockClose: number;
      depleted: number;
      restocked: number;
      restockDetected: boolean;
      costPriceClose: number | null;
      _costWeightedSum: number;
      _costWeightedCount: number;
    }
  >();

  for (const s of filtered) {
    const existing = map.get(s.summary_date);
    if (existing) {
      existing.stockClose += s.stock_close;
      existing.depleted += s.units_depleted;
      existing.restocked += s.units_restocked;
      if (s.restock_detected) existing.restockDetected = true;
      // B17 fix: weighted average cost by stock_close volume
      // cost_price_close é opcional desde a migration 20261207012000: para quem
      // não é supervisor+ a coluna não vem na resposta.
      if (typeof s.cost_price_close === 'number' && s.stock_close > 0) {
        existing._costWeightedSum += s.cost_price_close * s.stock_close;
        existing._costWeightedCount += s.stock_close;
        existing.costPriceClose = existing._costWeightedSum / existing._costWeightedCount;
      }
    } else {
      map.set(s.summary_date, {
        date: s.summary_date,
        stockClose: s.stock_close,
        depleted: s.units_depleted,
        restocked: s.units_restocked,
        restockDetected: s.restock_detected,
        costPriceClose: s.cost_price_close ?? null,
        _costWeightedSum: (s.cost_price_close ?? 0) * s.stock_close,
        _costWeightedCount: typeof s.cost_price_close === 'number' ? s.stock_close : 0,
      });
    }
  }

  // Strip internal fields before returning
  return Array.from(map.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ _costWeightedSum, _costWeightedCount, ...rest }) => rest);
}

/**
 * Extrai supplier_ids únicos dos summaries.
 */
export function extractUniqueSupplierIds(summaries: StockDailySummary[]): string[] {
  return [...new Set(summaries.map((s) => s.supplier_id).filter(Boolean))];
}
