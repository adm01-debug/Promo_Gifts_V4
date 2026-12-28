/**
 * Janela do "Chegou" no sino: no máximo 7 dias, a mesma semana do painel de
 * reposição. O filtro de período só encurta essa janela.
 */
import { format, subDays } from 'date-fns';
import type { StockNotificationCounts } from '@/hooks/products/useStockNotifications';

export const RESTOCK_BELL_WINDOW_DAYS = 7;

export function getRestockSince(since: string | null, now: Date = new Date()): string {
  const week = format(subDays(now, RESTOCK_BELL_WINDOW_DAYS), 'yyyy-MM-dd');
  return since && since > week ? since : week;
}

/** Contadores do período com o "Chegou" (e o total) na janela de 7 dias. */
export function withRestockWindow(
  period: StockNotificationCounts | undefined,
  week: StockNotificationCounts | undefined,
): StockNotificationCounts {
  const base = period ?? { stockout: 0, low_stock: 0, novelties: 0, restocks: 0, total: 0 };
  const restocks = week?.restocks ?? 0;
  return { ...base, restocks, total: base.total - base.restocks + restocks };
}
