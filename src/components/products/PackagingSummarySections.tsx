import { Boxes } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useProductPackagingSummary,
  type CompatiblePackaging,
  type FitRating,
  type IncludedPackaging,
} from '@/hooks/products/useProductPackagingSummary';
import { formatCurrency } from '@/lib/format';

const FIT_LABEL: Record<FitRating, string> = {
  good: 'Encaixe bom',
  loose: 'Encaixe folgado',
  tight: 'Encaixe justo',
};

function medidasInternas(dims: IncludedPackaging['dims_internal']): string | null {
  if (!dims) return null;
  const { h, w, l } = dims;
  if (h === null || w === null || l === null) return null;
  return `${h} × ${w} × ${l} cm`;
}

function Included({ item }: { item: IncludedPackaging }) {
  const medidas = medidasInternas(item.dims_internal);
  return (
    <li className="space-y-1 rounded-lg border border-border/50 bg-secondary/50 p-2.5">
      <p className="text-sm font-medium text-foreground">
        {item.name ?? 'Embalagem'}
        {(item.material || item.color) && (
          <span className="font-normal text-muted-foreground">
            {' '}
            · {[item.material, item.color].filter(Boolean).join(' · ')}
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-1">
        {item.can_customize && <Badge variant="secondary">personalizável</Badge>}
        {item.can_disable && <Badge variant="secondary">removível</Badge>}
        {item.has_cradle && <Badge variant="secondary">berço interno</Badge>}
      </div>
      <p className="text-xs text-muted-foreground">
        {medidas ? `Interno ${medidas} · ` : ''}
        {item.areas_count} {item.areas_count === 1 ? 'área' : 'áreas'} de gravação ·{' '}
        {item.techniques.length} {item.techniques.length === 1 ? 'técnica' : 'técnicas'}
      </p>
    </li>
  );
}

function Compatible({ item }: { item: CompatiblePackaging }) {
  return (
    <li className="space-y-1 rounded-lg border border-border/50 bg-secondary/50 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{item.name ?? item.sku ?? 'Caixa'}</p>
        {item.price !== null && (
          <span className="text-sm font-medium text-foreground">
            {formatCurrency(item.price)}
            <span className="text-xs font-normal text-muted-foreground"> /un</span>
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {item.recommended && <Badge>recomendada</Badge>}
        {item.fit_rating && <Badge variant="secondary">{FIT_LABEL[item.fit_rating]}</Badge>}
        {item.same_supplier && <Badge variant="outline">mesmo fornecedor</Badge>}
      </div>
      <p className="text-xs text-muted-foreground">
        {item.sku ?? '—'}
        {item.supplier ? ` · ${item.supplier}` : ''}
        {item.gap_min_mm !== null ? ` · folga ${item.gap_min_mm} mm` : ''}
      </p>
    </li>
  );
}

interface PackagingSummarySectionsProps {
  productId: string;
  enabled: boolean;
}

/**
 * Seções "Embalagem inclusa" e "Embalagens compatíveis" do PackagingModal
 * (fn_get_product_packaging_summary). O preço some quando a RPC devolve null.
 */
export function PackagingSummarySections({ productId, enabled }: PackagingSummarySectionsProps) {
  const { data, isLoading, isError, refetch } = useProductPackagingSummary(productId, enabled);

  return (
    <div className="space-y-5" data-testid="packaging-summary">
      <Separator className="bg-border/50" />
      {isLoading ? (
        <div className="space-y-2" data-testid="packaging-summary-loading">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <div className="space-y-2" data-testid="packaging-summary-error">
          <p className="text-sm text-destructive">
            Não foi possível carregar a lista de embalagens.
          </p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : data && !data.has_packaging && !data.has_options ? (
        <p className="text-sm text-muted-foreground" data-testid="packaging-summary-empty">
          Sem embalagem cadastrada.
        </p>
      ) : data ? (
        <>
          {data.included.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Boxes className="h-4 w-4 text-warning" aria-hidden />
                Embalagem inclusa
              </h3>
              <ul className="space-y-2" data-testid="packaging-included">
                {data.included.map((item) => (
                  <Included key={item.id} item={item} />
                ))}
              </ul>
            </section>
          )}
          {data.compatible.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Boxes className="h-4 w-4 text-info" aria-hidden />
                Embalagens compatíveis
              </h3>
              <ul className="space-y-2" data-testid="packaging-compatible">
                {data.compatible.map((item) => (
                  <Compatible key={item.packaging_id} item={item} />
                ))}
              </ul>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
