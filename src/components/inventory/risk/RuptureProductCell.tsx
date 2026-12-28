/**
 * Produto, variação e data prevista de uma linha do painel de risco, tirados do
 * estoque que a própria tela já carrega (`variant-stock-data`).
 */
import { useQuery } from '@tanstack/react-query';
import { fetchAndProcessStockData } from '@/hooks/stock/stockFetcher';
import { STOCK_STALE_TIME_MS } from '@/lib/inventory/stock-cache';

interface RuptureIdentity {
  productName: string;
  variantLabel: string;
  expectedDate?: string;
  expectedQuantity?: number;
}

type StockData = Awaited<ReturnType<typeof fetchAndProcessStockData>>;

// Calculado uma vez por carga de estoque, e não uma vez por linha da tabela.
const cache = new WeakMap<StockData, Map<string, RuptureIdentity>>();

function identities(data: StockData): Map<string, RuptureIdentity> {
  let map = cache.get(data);
  if (map) return map;
  map = new Map();
  for (const product of data.productStocks ?? []) {
    for (const variant of product.variants ?? []) {
      map.set(variant.variantId, {
        productName: product.productName,
        variantLabel: [variant.colorName, variant.sizeName].filter(Boolean).join(' · '),
        expectedDate: variant.futureStockDate,
        expectedQuantity: variant.futureStock,
      });
    }
  }
  cache.set(data, map);
  return map;
}

/** "2027-01-15" → "15/01" sem passar por fuso. */
function formatDay(date: string): string {
  const [, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}`;
}

export function RuptureProductCell({ variantId, sku }: { variantId: string; sku: string | null }) {
  const { data } = useQuery({
    queryKey: ['variant-stock-data'],
    queryFn: fetchAndProcessStockData,
    staleTime: STOCK_STALE_TIME_MS,
    refetchOnWindowFocus: false,
    select: identities,
  });
  const identity = data?.get(variantId);

  return (
    <div className="max-w-[220px]">
      <p className="truncate text-xs font-medium">
        {identity?.productName ?? sku ?? `${variantId.slice(0, 8)}…`}
      </p>
      <p className="truncate text-[10px] text-muted-foreground">
        {[identity?.variantLabel, sku].filter(Boolean).join(' · ')}
      </p>
      {identity?.expectedDate && (
        <p className="text-[10px] text-primary">
          Previsão {formatDay(identity.expectedDate)}
          {identity.expectedQuantity
            ? ` (${identity.expectedQuantity.toLocaleString('pt-BR')})`
            : ''}
        </p>
      )}
    </div>
  );
}
