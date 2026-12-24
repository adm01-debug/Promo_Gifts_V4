/**
 * CategoryCatalogDetails — painel somente leitura no diálogo de edição de categoria:
 *  - Cores da categoria (RPC get_category_colors / tabela category_colors), com marca de primária.
 *  - Atributos da categoria (tabela category_attributes): quantidade mínima, filtráveis etc.
 * A edição desses vínculos fica fora desta tela.
 */
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useCategoryAttributes } from '@/hooks/products/useCategoryAttributes';
import { useCategoryColors } from '@/hooks/products/useCategoryColors';

interface CategoryCatalogDetailsProps {
  categoryId: string;
  categorySlug?: string | null;
}

export function CategoryCatalogDetails({ categoryId, categorySlug }: CategoryCatalogDetailsProps) {
  const colors = useCategoryColors(categorySlug);
  const attributes = useCategoryAttributes(categoryId);

  const colorList = colors.data ?? [];
  const attributeList = attributes.data ?? [];

  return (
    <div className="space-y-3 border-t pt-3" data-testid="category-catalog-details">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold">Cores da categoria</p>
        {colors.isLoading ? (
          <Skeleton className="h-6 w-full" />
        ) : colors.isError ? (
          <p className="text-xs text-destructive">Não foi possível carregar a paleta de cores.</p>
        ) : colorList.length === 0 ? (
          <p className="text-xs text-muted-foreground">Sem cores vinculadas.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {colorList.map((c) => (
              <li
                key={c.color_group_id}
                className="flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs"
                title={`${c.color_hex} · ${c.variations_count} variação(ões)`}
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-full border"
                  style={{ backgroundColor: c.color_hex }}
                />
                {c.color_group_name}
                {c.is_primary && (
                  <Badge variant="secondary" className="px-1 py-0 text-[9px]">
                    primária
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold">Atributos</p>
        {attributes.isLoading ? (
          <Skeleton className="h-6 w-full" />
        ) : attributes.isError ? (
          <p className="text-xs text-destructive">Não foi possível carregar os atributos.</p>
        ) : attributeList.length === 0 ? (
          <p className="text-xs text-muted-foreground">Sem atributos configurados.</p>
        ) : (
          <ul className="space-y-0.5 text-xs">
            {attributeList.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <span className="font-mono">{a.attribute_key}</span>
                <span className="text-muted-foreground">{a.attribute_value ?? '—'}</span>
                {a.is_filterable && (
                  <Badge variant="outline" className="px-1 py-0 text-[9px]">
                    filtrável
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
