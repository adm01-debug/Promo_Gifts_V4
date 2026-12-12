import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { MaterialType } from '@/services/materialService';

export interface MaterialExtraction {
  primaryMaterial: string;
  allMaterials: string[];
  materialTypeId: string | null;
  materialTypeSlug: string | null;
  attributes: Record<string, boolean>;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Converte o JSON de `extract_product_material` em tipo estrito. */
export function parseMaterialExtraction(raw: unknown): MaterialExtraction {
  if (!isRecord(raw)) throw new Error('Resposta inválida de extract_product_material');
  const attrs = isRecord(raw.attributes) ? raw.attributes : {};
  return {
    primaryMaterial: typeof raw.primary_material === 'string' ? raw.primary_material : 'INDEFINIDO',
    allMaterials: Array.isArray(raw.all_materials)
      ? raw.all_materials.filter((m): m is string => typeof m === 'string')
      : [],
    materialTypeId: typeof raw.material_type_id === 'string' ? raw.material_type_id : null,
    materialTypeSlug: typeof raw.material_type_slug === 'string' ? raw.material_type_slug : null,
    attributes: Object.fromEntries(
      Object.entries(attrs).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'),
    ),
  };
}

export interface MaterialSuggestion {
  /** id em `material_types` (mesmo id gravado em `product_materials.material_id`). */
  materialId: string;
  name: string;
  isPrimary: boolean;
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/**
 * Sugestões aplicáveis: o material primário vem resolvido pelo banco (`material_type_id`); os
 * demais códigos só entram se casarem (slug ou nome) com um `material_types` existente.
 * Códigos sem tipo no cadastro e "INDEFINIDO" são descartados.
 */
export function resolveMaterialSuggestions(
  extraction: MaterialExtraction,
  types: MaterialType[],
): MaterialSuggestion[] {
  const byId = new Map(types.map((t) => [t.id, t]));
  const out = new Map<string, MaterialSuggestion>();

  const primary = extraction.materialTypeId ? byId.get(extraction.materialTypeId) : undefined;
  if (primary) out.set(primary.id, { materialId: primary.id, name: primary.name, isPrimary: true });

  for (const code of extraction.allMaterials) {
    if (code === 'INDEFINIDO') continue;
    const c = norm(code);
    const type = types.find((t) => norm(t.slug) === c || norm(t.name) === c);
    if (type && !out.has(type.id)) {
      out.set(type.id, { materialId: type.id, name: type.name, isPrimary: false });
    }
  }
  return [...out.values()];
}

/**
 * Sugere materiais pelo nome e descrição do produto (RPC `extract_product_material`,
 * SECURITY INVOKER; só lê `material_types`). Não grava nada: a aplicação é um clique do usuário.
 */
export function useSuggestProductMaterials() {
  return useMutation({
    mutationFn: async (input: {
      productName: string;
      productDescription: string;
    }): Promise<MaterialExtraction> => {
      const { data, error } = await supabase.rpc('extract_product_material', {
        product_name: input.productName,
        product_description: input.productDescription,
      });
      if (error) throw error;
      return parseMaterialExtraction(data);
    },
  });
}
