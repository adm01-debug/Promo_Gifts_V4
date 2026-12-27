/**
 * Saúde comercial do kit: preço por kit contra a faixa P25–P75 dos kits prontos
 * do mesmo tipo. A RLS de `custom_kits` limita o histórico aos kits que o
 * usuário já pode ver. Sem margem: não há custo nesta tela.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Activity } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { KitType } from '@/lib/kit-builder/types';

const MIN_SAMPLE = 5;

function percentile(sorted: number[], fraction: number): number {
  const index = fraction * (sorted.length - 1);
  const low = sorted[Math.floor(index)] ?? 0;
  const high = sorted[Math.ceil(index)] ?? low;
  return low + (high - low) * (index - Math.floor(index));
}

function describePosition(price: number, floor: number, ceiling: number): string {
  if (price > ceiling) return 'Este kit está acima da faixa usual.';
  if (price < floor) return 'Este kit está abaixo da faixa usual.';
  return 'Este kit está dentro da faixa usual.';
}

interface KitPriceHistoryCardProps {
  kitType: KitType;
  unitPrice: number;
  currentKitId?: string;
}

export function KitPriceHistoryCard({
  kitType,
  unitPrice,
  currentKitId,
}: KitPriceHistoryCardProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['kit-price-history', kitType, currentKitId ?? null],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      // rls-allow: custom_kits já filtra por dono, colaborador ou coordenação
      let query = supabase
        .from('custom_kits')
        .select('total_price, kit_quantity')
        .eq('kit_type', kitType)
        .eq('status', 'ready')
        .gt('total_price', 0);
      if (currentKitId) query = query.neq('id', currentKitId);
      const { data: rows, error } = await query
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (rows ?? [])
        .map((row) => Number(row.total_price) / Math.max(Number(row.kit_quantity) || 1, 1))
        .sort((a, b) => a - b);
    },
  });

  if (unitPrice <= 0) return null;

  const prices = data ?? [];
  const floor = percentile(prices, 0.25);
  const ceiling = percentile(prices, 0.75);

  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
          <Activity className="h-4 w-4 text-primary" />
          Saúde comercial do kit
        </h3>
        {isLoading ? (
          <Skeleton className="h-12 rounded-md" />
        ) : isError ? (
          <p className="text-xs text-muted-foreground" role="alert">
            Não foi possível carregar o histórico de preços.
          </p>
        ) : prices.length < MIN_SAMPLE ? (
          <p className="text-xs text-muted-foreground">
            Sem histórico suficiente para comparar o preço ({prices.length} de {MIN_SAMPLE} kits
            prontos do mesmo tipo).
          </p>
        ) : (
          <>
            <p className="text-sm font-medium">{describePosition(unitPrice, floor, ceiling)}</p>
            <p className="text-xs text-muted-foreground">
              Preço por kit: {formatCurrency(unitPrice)}. Faixa usual: {formatCurrency(floor)} a{' '}
              {formatCurrency(ceiling)}, em {prices.length} kits prontos do mesmo tipo que você pode
              ver.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
