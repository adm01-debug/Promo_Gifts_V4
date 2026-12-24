/**
 * Dicionario de tipos padronizados de peca de kit (kit_component_types, ~130 tipos).
 * product_kit_components.component_type_code tem FK para este dicionario; o banco herda material
 * e personalizacao do tipo (fn_pkc_auto_inherit_material, fn_kit_component_inherit_personalization).
 * Leitura liberada a authenticated (auth_read_kit_component_types).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const KIT_COMPONENT_TYPES_QUERY_KEY = 'kit-component-types';

export interface KitComponentType {
  code: string;
  name: string;
  category: string | null;
  typicalLengthMm: number | null;
  typicalWidthMm: number | null;
  typicalHeightMm: number | null;
  typicalWeightG: number | null;
  isPersonalizableByDefault: boolean;
}

export const KIT_COMPONENT_CATEGORY_LABELS: Record<string, string> = {
  utensilio: 'Utensílios',
  complemento: 'Complementos',
  acessorio: 'Acessórios',
  embalagem: 'Embalagens',
};

export function kitCategoryLabel(category: string | null): string {
  if (!category) return 'Outros';
  return KIT_COMPONENT_CATEGORY_LABELS[category] ?? category;
}

export async function fetchKitComponentTypes(): Promise<KitComponentType[]> {
  const { data, error } = await supabase
    .from('kit_component_types')
    .select(
      'code, name, category, typical_length_mm, typical_width_mm, typical_height_mm, typical_weight_g, is_personalizable_by_default',
    )
    .eq('is_active', true)
    .order('category')
    .order('display_order')
    .order('name');
  if (error) throw error;
  return (data ?? []).map((t) => ({
    code: t.code,
    name: t.name,
    category: t.category,
    typicalLengthMm: t.typical_length_mm,
    typicalWidthMm: t.typical_width_mm,
    typicalHeightMm: t.typical_height_mm,
    typicalWeightG: t.typical_weight_g,
    isPersonalizableByDefault: t.is_personalizable_by_default,
  }));
}

export function useKitComponentTypes() {
  return useQuery({
    queryKey: [KIT_COMPONENT_TYPES_QUERY_KEY],
    queryFn: fetchKitComponentTypes,
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
