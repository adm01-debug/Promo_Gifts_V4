import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useProductPackagingFlags } from '@/hooks/products/useProductPackagingFlags';

interface ProductPackagingFlagsProps {
  productId: string;
  onOpen: () => void;
}

/**
 * Chips "Embalagem inclusa / opcional / obrigatória" ao lado do PackagingBadge
 * (fn_product_has_packaging). Clicar abre o PackagingModal. Sem flag, não renderiza.
 */
export function ProductPackagingFlags({ productId, onOpen }: ProductPackagingFlagsProps) {
  const { data, isLoading } = useProductPackagingFlags(productId);

  if (isLoading) return <Skeleton className="h-5 w-24" data-testid="packaging-flags-loading" />;
  if (!data) return null;

  const chips = [
    data.has_included && 'Embalagem inclusa',
    data.has_optional && 'Embalagem opcional',
    data.has_required && 'Embalagem obrigatória',
  ].filter((c): c is string => typeof c === 'string');
  if (chips.length === 0) return null;

  return (
    <>
      {chips.map((rotulo) => (
        <button
          key={rotulo}
          type="button"
          onClick={onOpen}
          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="packaging-flag"
        >
          <Badge variant="outline" className="cursor-pointer px-2 py-0.5 text-[11px]">
            {rotulo}
          </Badge>
        </button>
      ))}
    </>
  );
}
