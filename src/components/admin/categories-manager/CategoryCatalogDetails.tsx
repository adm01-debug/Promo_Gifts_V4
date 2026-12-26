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

const ATTRIBUTE_LABELS: Record<string, string> = {
  aco_reciclado_pct: 'Aço reciclado (%)',
  anti_vazamento: 'Antivazamento',
  capacidade_ml: 'Capacidade (ml)',
  certificacao_food_grade: 'Certificação para alimentos',
  horas_frio: 'Horas de conservação a frio',
  horas_quente: 'Horas de conservação a quente',
  inclui_agenda: 'Inclui agenda',
  inclui_caderneta: 'Inclui caderneta',
  inclui_caneta: 'Inclui caneta',
  inclui_chaveiro: 'Inclui chaveiro',
  inclui_estojo: 'Inclui estojo',
  inclui_porta_cartao: 'Inclui porta-cartão',
  isolamento_vacuo: 'Isolamento a vácuo',
  material_tampa: 'Material da tampa',
  min_quantity: 'Quantidade mínima',
  publico_alvo: 'Público-alvo',
  qtd_pecas: 'Quantidade de peças',
  tem_porta_caneta: 'Tem porta-caneta',
  tem_post_it: 'Tem post-it',
  tipo_parede: 'Tipo de parede',
};

function attributeLabel(key: string): string {
  const fallback = key.replace(/_/g, ' ');
  return ATTRIBUTE_LABELS[key] ?? fallback.charAt(0).toUpperCase() + fallback.slice(1);
}

/** attribute_value é texto: pode vir nulo, 'true'/'false' ou uma lista em JSON. */
function attributeValue(value: string | null): string {
  if (!value) return 'Não informado';
  if (value === 'true') return 'Sim';
  if (value === 'false') return 'Não';
  if (!value.startsWith('[')) return value;
  try {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return value;
    return list.join(', ') || 'Não informado';
  } catch {
    return value;
  }
}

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
                <span>{attributeLabel(a.attribute_key)}</span>
                <span className="text-muted-foreground">{attributeValue(a.attribute_value)}</span>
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
