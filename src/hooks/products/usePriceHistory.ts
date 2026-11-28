/**
 * usePriceHistory — histórico de alterações de preço de uma variante.
 * Lê `price_history` (alimentada pelo trigger trg_log_price_change em product_variants).
 * O preço fica em `new_values->>price`; o custo em `new_values->>cost_1`.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PricePoint } from '@/components/products/PriceHistoryChart';

const MAX_POINTS = 90;

export interface PriceHistoryResult {
  points: PricePoint[];
  /** Motivo/última alteração, exibido como legenda do card. */
  lastChangeType: string | null;
}

function extractPrice(newValues: unknown): number | null {
  if (!newValues || typeof newValues !== 'object') return null;
  const raw =
    'price' in newValues
      ? newValues.price
      : 'sale_price' in newValues
        ? newValues.sale_price
        : 'cost_1' in newValues
          ? newValues.cost_1
          : undefined;
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function usePriceHistory(variantId: string | null | undefined) {
  return useQuery<PriceHistoryResult>({
    queryKey: ['price-history', variantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_history')
        .select('changed_at,new_values,change_type')
        .eq('variant_id', variantId!)
        .order('changed_at', { ascending: false })
        .limit(MAX_POINTS);

      if (error) throw error;

      const rows = (data ?? [])
        .map((r) => ({
          date: r.changed_at ?? '',
          price: extractPrice(r.new_values),
          changeType: r.change_type,
        }))
        .filter((r): r is { date: string; price: number; changeType: string } => r.price !== null)
        .reverse(); // cronológico (ascendente) para o gráfico

      return {
        points: rows.map(({ date, price }) => ({ date, price })),
        lastChangeType: rows.length ? rows[rows.length - 1].changeType : null,
      };
    },
    enabled: !!variantId,
    staleTime: 5 * 60 * 1000,
    retry: false, // tabela pode negar acesso por RLS — não insistir
  });
}