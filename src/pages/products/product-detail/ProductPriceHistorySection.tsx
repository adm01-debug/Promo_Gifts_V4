import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { usePriceHistory } from '@/hooks/products/usePriceHistory';

const PriceHistoryChart = lazyWithRetry(() =>
  import('@/components/products/PriceHistoryChart').then((m) => ({ default: m.PriceHistoryChart })),
);

const PRICE_CHANGE_LABELS: Record<string, string> = {
  cost_update: 'custo atualizado',
  markup_update: 'markup atualizado',
  api_sync: 'sincronização automática',
  manual_adjustment: 'ajuste manual',
  price_correction: 'correção de preço',
};

interface ProductPriceHistorySectionProps {
  variantId: string | null;
}

/** Bloco "Histórico de Preços" da PDP: carrega o histórico da variante e titula pelo último evento. */
export function ProductPriceHistorySection({ variantId }: ProductPriceHistorySectionProps) {
  const priceHistory = usePriceHistory(variantId);
  const lastChangeType = priceHistory.data?.lastChangeType;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:gap-6">
      <Suspense fallback={<Skeleton className="h-[300px] w-full" />}>
        <PriceHistoryChart
          data={priceHistory.data?.points ?? []}
          title={
            lastChangeType
              ? `Histórico de Preços — ${PRICE_CHANGE_LABELS[lastChangeType] ?? lastChangeType}`
              : 'Histórico de Preços'
          }
        />
      </Suspense>
    </div>
  );
}
