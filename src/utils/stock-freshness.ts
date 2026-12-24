/**
 * Stock Freshness Utility (P0 #44)
 *
 * Calcula há quanto tempo o **estoque** de uma variante foi de fato sincronizado
 * com o fornecedor. Usado pelo `StockFreshnessBadge`.
 *
 * Por que não usar `priceUpdatedAt`: `products.last_stock_update_at` e
 * `product_variants.last_sync_at` recebem `now()` do enriquecimento a cada
 * execução, mesmo sem dado novo do fornecedor — em 2026-12-04 marcavam o dia
 * corrente sobre números de junho. A idade real vem de
 * `variant_supplier_sources.stock_synced_at` (Ouro), exposta pela RPC
 * `fn_variant_stock_freshness` (migration 20261220192000).
 *
 * Reusa o vocabulário visual e as faixas de `price-freshness.ts`: o vendedor já
 * conhece a semântica de "fresco / próximo do limite / defasado".
 */
import {
  DEFAULT_PRICE_FRESHNESS_THRESHOLD_DAYS,
  formatPriceDateLong,
  type PriceFreshnessStatus,
} from './price-freshness';

export type StockFreshnessStatus = PriceFreshnessStatus;

export interface StockFreshness {
  status: StockFreshnessStatus;
  daysSinceUpdate: number | null;
  thresholdDays: number;
  /** Texto curto para UI inline, ex.: "Estoque sincronizado há 12 dias". */
  label: string;
  /** Texto do tooltip com data absoluta e a consequência prática. */
  tooltip: string;
  shouldWarn: boolean;
  isStale: boolean;
}

/**
 * Estoque muda mais rápido que preço: 15 dias já é suficiente para o número
 * envelhecer. O preço usa 60 por padrão.
 */
export const DEFAULT_STOCK_FRESHNESS_THRESHOLD_DAYS = 15;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function formatRelativeDays(days: number): string {
  if (days === 0) return 'hoje';
  if (days === 1) return 'há 1 dia';
  return `há ${days} dias`;
}

export function getStockFreshness(
  stockSyncedAt: Date | string | null | undefined,
  thresholdDays: number | null | undefined,
): StockFreshness {
  const threshold =
    typeof thresholdDays === 'number' && thresholdDays > 0
      ? Math.floor(thresholdDays)
      : DEFAULT_STOCK_FRESHNESS_THRESHOLD_DAYS;

  if (!stockSyncedAt) {
    return {
      status: 'unknown',
      daysSinceUpdate: null,
      thresholdDays: threshold,
      label: 'Estoque sem data de sincronização',
      tooltip:
        'Não há registro de quando o estoque deste item foi sincronizado com o fornecedor. Confirme a disponibilidade antes de prometer prazo ao cliente.',
      shouldWarn: false,
      isStale: false,
    };
  }

  const date = stockSyncedAt instanceof Date ? stockSyncedAt : new Date(stockSyncedAt);
  if (Number.isNaN(date.getTime())) {
    return {
      status: 'unknown',
      daysSinceUpdate: null,
      thresholdDays: threshold,
      label: 'Data de sincronização inválida',
      tooltip:
        'A data de sincronização do estoque é inválida. Confirme a disponibilidade diretamente com o fornecedor.',
      shouldWarn: false,
      isStale: false,
    };
  }

  const days = Math.max(0, Math.floor((Date.now() - date.getTime()) / MS_PER_DAY));
  const absoluteLong = formatPriceDateLong(date);
  const relative = formatRelativeDays(days);
  const baseTooltip = `Estoque sincronizado com o fornecedor em ${absoluteLong} (${relative}). Validade configurada: ${threshold} dias.`;

  if (days >= threshold) {
    return {
      status: 'stale',
      daysSinceUpdate: days,
      thresholdDays: threshold,
      label: `Estoque pode estar desatualizado (${relative})`,
      tooltip: `${baseTooltip} O fornecedor não envia estoque há mais que o prazo — confirme a disponibilidade antes de fechar o pedido.`,
      shouldWarn: true,
      isStale: true,
    };
  }

  if (days > Math.floor(threshold / 2)) {
    return {
      status: 'aging',
      daysSinceUpdate: days,
      thresholdDays: threshold,
      label: `Estoque sincronizado ${relative}`,
      tooltip: `${baseTooltip} Está se aproximando do limite — vale confirmar a disponibilidade.`,
      shouldWarn: true,
      isStale: false,
    };
  }

  return {
    status: 'fresh',
    daysSinceUpdate: days,
    thresholdDays: threshold,
    label: `Estoque sincronizado ${relative}`,
    tooltip: `${baseTooltip} Estoque dentro do prazo de validade.`,
    shouldWarn: false,
    isStale: false,
  };
}

export { DEFAULT_PRICE_FRESHNESS_THRESHOLD_DAYS };
