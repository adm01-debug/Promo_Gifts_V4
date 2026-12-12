import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { productPropertyIcon } from '@/components/products/productPropertyIcons';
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
            {group.items.map((item) => {
              const Icon = productPropertyIcon(item.iconCode);
              return (
                <Badge
                  key={item.code}
                  variant={item.isThermal ? 'default' : 'secondary'}
                  className="gap-1"
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {item.label}
                  {item.isThermal && (
                    <span className="ml-1 rounded bg-primary/10 px-1 text-[9px] font-semibold text-primary">
                      Térmico
                    </span>
                  )}
                </Badge>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
