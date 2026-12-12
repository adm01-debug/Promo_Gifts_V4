/**
 * Curva ABC do catalogo — RPC get_abc_curve(p_metric, p_limit).
 * Metricas: stock_value (valor imobilizado), revenue (faturamento),
 * quantity (unidades vendidas).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type AbcMetric = 'quantity' | 'revenue' | 'stock_value';

export interface AbcRow {
  rank_position: number;
  product_id: string;
  sku: string;
  name: string;
  metric_value: number;
  percentage: number;
  cumulative_percentage: number;
  abc_class: string;
  stock_quantity: number;
  stock_value: number;
}

export interface AbcSummary {
  rows: AbcRow[];
  totals: Record<'A' | 'B' | 'C', { produtos: number; valor: number; share: number }>;
  metricTotal: number;
}

const EMPTY_TOTALS: AbcSummary['totals'] = {
  A: { produtos: 0, valor: 0, share: 0 },
  B: { produtos: 0, valor: 0, share: 0 },
  C: { produtos: 0, valor: 0, share: 0 },
};

function summarize(rows: AbcRow[]): AbcSummary {
  const totals: AbcSummary['totals'] = {
    A: { produtos: 0, valor: 0, share: 0 },
    B: { produtos: 0, valor: 0, share: 0 },
    C: { produtos: 0, valor: 0, share: 0 },
  };
  let metricTotal = 0;
  for (const row of rows) {
    const key = row.abc_class === 'A' ? 'A' : row.abc_class === 'B' ? 'B' : 'C';
    totals[key].produtos += 1;
    totals[key].valor += row.metric_value;
    metricTotal += row.metric_value;
  }
  if (metricTotal > 0) {
    for (const key of ['A', 'B', 'C'] as const) {
      totals[key].share = (totals[key].valor / metricTotal) * 100;
    }
  }
  return { rows, totals, metricTotal };
}

export function useAbcCurve(metric: AbcMetric, limit = 200) {
  return useQuery({
    queryKey: ['abc-curve', metric, limit] as const,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    queryFn: async (): Promise<AbcSummary> => {
      const { data, error } = await supabase.rpc('get_abc_curve', {
        p_metric: metric,
        p_limit: limit,
      });
      if (error) throw error;
      if (!Array.isArray(data)) return { rows: [], totals: EMPTY_TOTALS, metricTotal: 0 };
      return summarize(data);
    },
  });
}
