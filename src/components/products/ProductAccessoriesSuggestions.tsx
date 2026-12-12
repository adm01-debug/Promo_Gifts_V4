import { Link } from 'react-router-dom';
import { Gift } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useProductAccessories } from '@/hooks/products/useProductAccessories';

interface ProductAccessoriesSuggestionsProps {
  productId: string;
}

/**
 * Sugestões de acessório/embalagem configuradas para a categoria do produto
 * (fn_get_product_accessories). Some quando a categoria não tem regra ativa.
 */
export function ProductAccessoriesSuggestions({ productId }: ProductAccessoriesSuggestionsProps) {
  const { data, isLoading } = useProductAccessories(productId);

  if (isLoading) {
    return <Skeleton className="h-9 w-64" data-testid="accessories-loading" />;
  }
  if (!data || data.length === 0) return null;

  return (
    <ul className="space-y-1.5" data-testid="product-accessories" aria-label="Acessórios sugeridos">
      {data.map((item) => (
        <li
          key={`${item.relationship_type}-${item.accessory_category_id}`}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-secondary/30 px-3 py-1.5 text-sm"
        >
          <Gift className="h-3.5 w-3.5 text-warning" aria-hidden />
          <Link
            to={`/filtros?categories=${item.accessory_category_id}`}
            className="font-medium text-foreground hover:underline"
          >
            {item.display_label}
          </Link>
          <span className="text-xs text-muted-foreground">{item.accessory_category_name}</span>
          {item.is_required && <Badge variant="destructive">obrigatório</Badge>}
        </li>
      ))}
    </ul>
  );
}
