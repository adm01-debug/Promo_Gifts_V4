import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Características do produto (`product_properties` + `property_definitions`, origem API SPOT), via
 * RPC `fn_get_product_properties` (INVOKER; `property_definitions` só tem SELECT para authenticated).
 */
export interface ProductPropertyRow {
  property_code: string;
  property_name: string;
  property_category: string;
  property_value: string;
  icon_code: string;
  is_thermal: boolean;
}

export interface PropertyGroup {
  category: string;
  label: string;
  items: Array<{ code: string; label: string; isThermal: boolean; iconCode: string | null }>;
}

const CATEGORY_ORDER = ['thermal', 'material', 'certification', 'sustainability'];
const CATEGORY_LABEL: Record<string, string> = {
  thermal: 'Térmicos',
  material: 'Material',
  certification: 'Certificações',
  sustainability: 'Sustentabilidade',
  feature: 'Funcionalidades',
  notebook: 'Caderno',
  writing: 'Escrita',
  electronics: 'Eletrônicos',
  packaging: 'Embalagem',
  legal: 'Legal',
  origin: 'Origem',
};

function categoryLabel(category: string): string {
  if (CATEGORY_LABEL[category]) return CATEGORY_LABEL[category];
  return category === '' ? 'Outras características' : category.charAt(0).toUpperCase() + category.slice(1);
}

function isHidden(value: string | null | undefined): boolean {
  const v = (value ?? '').trim().toLowerCase();
  return v === 'false' || v === '0' || v === 'não' || v === 'nao';
}

/**
 * Agrupa por categoria (térmico primeiro) e esconde as propriedades marcadas como falsas.
 * Valor `true`/vazio mostra só o nome; qualquer outro valor vira "Nome: valor".
 */
export function groupProperties(rows: ProductPropertyRow[]): PropertyGroup[] {
  const groups = new Map<string, PropertyGroup>();
  for (const row of rows) {
    if (isHidden(row.property_value)) continue;
    const category = (row.property_category ?? '').trim();
    const value = (row.property_value ?? '').trim();
    const showValue = value !== '' && value.toLowerCase() !== 'true' && value !== '1';
    const group = groups.get(category) ?? { category, label: categoryLabel(category), items: [] };
    group.items.push({
      code: row.property_code,
      label: showValue ? `${row.property_name}: ${value}` : row.property_name,
      isThermal: row.is_thermal,
      iconCode: (row.icon_code ?? '').trim() || null,
    });
    groups.set(category, group);
  }
  const rank = (c: string) => {
    const i = CATEGORY_ORDER.indexOf(c);
    return i === -1 ? CATEGORY_ORDER.length : i;
  };
  return [...groups.values()].sort(
    (a, b) => rank(a.category) - rank(b.category) || a.label.localeCompare(b.label),
  );
}

export function useProductProperties(productId: string | undefined) {
  return useQuery({
    queryKey: ['product-properties', productId],
    enabled: Boolean(productId),
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<PropertyGroup[]> => {
      const { data, error } = await supabase.rpc('fn_get_product_properties', {
        p_product_id: productId!,
      });
      if (error) throw error;
      return groupProperties(data ?? []);
    },
  });
}
