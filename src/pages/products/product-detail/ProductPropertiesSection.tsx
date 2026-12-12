import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useProductProperties } from '@/hooks/products/useProductProperties';

/** Bloco "Características" da PDP: selos e diferenciais do produto agrupados por categoria. */
export function ProductPropertiesSection({ productId }: { productId: string }) {
  const { data, isLoading, isError } = useProductProperties(productId);

  if (isLoading) {
    return <Skeleton className="h-20 w-full" data-testid="product-properties-loading" />;
  }
  // Erro discreto e lista vazia: a seção some, a PDP segue normal.
  if (isError || !data || data.length === 0) return null;

  return (
    <section aria-labelledby="product-properties-title" data-testid="product-properties">
      <h2 id="product-properties-title" className="mb-3 font-display text-lg font-semibold">
        Características
      </h2>
      <div className="space-y-3">
        {data.map((group) => (
          <div key={group.category} className="flex flex-wrap items-center gap-2">
            <span className="w-32 text-xs uppercase tracking-wide text-muted-foreground">
              {group.label}
            </span>
            {group.items.map((item) => (
              <Badge key={item.code} variant={item.isThermal ? 'default' : 'secondary'}>
                {item.label}
              </Badge>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
