/**
 * ProductCatalogInfoBlock — bloco da página de produto com 3 informações de catálogo antes sem tela:
 *  - Quantidade mínima da categoria (category_attributes.min_quantity). É aviso, não bloqueio.
 *  - Acessórios e embalagens sugeridos (RPC fn_get_product_accessories).
 *  - Composição de material por parte (RPC get_product_composition).
 * Cada seção some quando não há dado; erro de carga não derruba a página (seção omitida).
 */
import { Link } from 'react-router-dom';
import { AlertCircle, Layers, PackagePlus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useCategoryMinQuantity } from '@/hooks/products/useCategoryMinQuantity';
import { RELATIONSHIP_LABELS, useProductAccessories } from '@/hooks/products/useProductAccessories';
import { useProductComposition } from '@/hooks/products/useProductComposition';

interface ProductCatalogInfoBlockProps {
  productId: string;
  categoryId?: string | null;
  categoryName?: string | null;
}

export function ProductCatalogInfoBlock({
  productId,
  categoryId,
  categoryName,
}: ProductCatalogInfoBlockProps) {
  const minQty = useCategoryMinQuantity(categoryId);
  const accessories = useProductAccessories(productId);
  const composition = useProductComposition(productId);

  const minQuantity = minQty.data ?? null;
  const accessoryList = accessories.data ?? [];
  const compositionParts = composition.data ?? [];

  const loading = minQty.isLoading || accessories.isLoading || composition.isLoading;
  const hasContent =
    minQuantity !== null || accessoryList.length > 0 || compositionParts.length > 0;

  if (loading && !hasContent) {
    return <Skeleton className="h-16 w-full" data-testid="product-catalog-info-loading" />;
  }
  if (!hasContent) return null;

  return (
    <section
      className="space-y-4 rounded-xl border bg-card p-4"
      aria-label="Informações de catálogo do produto"
      data-testid="product-catalog-info"
    >
      {minQuantity !== null && (
        <div
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm"
          data-testid="product-category-min-quantity"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Quantidade mínima desta categoria
            {categoryName ? ` (${categoryName})` : ''}: <strong>{minQuantity} un.</strong>
          </p>
        </div>
      )}

      {accessoryList.length > 0 && (
        <div className="space-y-2" data-testid="product-accessories">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <PackagePlus className="h-4 w-4 text-primary" />
            Acessórios e embalagens sugeridos
          </h3>
          <ul className="flex flex-wrap gap-2">
            {accessoryList.map((a) => (
              <li key={`${a.accessory_category_id}-${a.relationship_type}`}>
                <Link
                  to={`/filtros?categories=${a.accessory_category_id}`}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors hover:border-primary/50 hover:bg-muted"
                >
                  <span className="font-medium">
                    {a.display_label || a.accessory_category_name}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {RELATIONSHIP_LABELS[a.relationship_type] ?? a.relationship_type}
                  </Badge>
                  {a.is_required && (
                    <Badge variant="destructive" className="text-[10px]">
                      Obrigatório
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {compositionParts.length > 0 && (
        <div className="space-y-2" data-testid="product-composition">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Layers className="h-4 w-4 text-primary" />
            Composição
          </h3>
          <ul className="space-y-1 text-sm">
            {compositionParts.map((p) => (
              <li key={p.part}>
                <span className="font-medium">{p.part}:</span>{' '}
                {p.items
                  .map((i) =>
                    i.percentage === null ? i.material : `${i.material} (${i.percentage}%)`,
                  )
                  .join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
