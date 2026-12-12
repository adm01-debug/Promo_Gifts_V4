/**
 * Resumo logistico de um kit (fn_calculate_kit_dimensions): agrega os componentes em n de pecas,
 * peso total, embalagem externa/interna, materiais e % de enriquecimento completo.
 * A funcao e INVOKER (vale a RLS de product_kit_components) e devolve 0 linhas quando o kit nao
 * tem componentes: nesse caso o hook devolve null.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const KIT_DIMENSIONS_QUERY_KEY = 'kit-dimensions-summary';

export interface KitDimensionsSummary {
  totalComponents: number;
  totalPieces: number;
  totalWeightG: number;
  packagingExt: { lengthMm: number | null; widthMm: number | null; heightMm: number | null };
  packagingInt: { lengthMm: number | null; widthMm: number | null; heightMm: number | null };
  packagingMaterial: string | null;
  packagingType: string | null;
  materials: string[];
  enrichmentComplete: boolean;
  enrichmentPct: number;
}

export async function fetchKitDimensionsSummary(
  kitId: string,
): Promise<KitDimensionsSummary | null> {
  const { data, error } = await supabase.rpc('fn_calculate_kit_dimensions', { p_kit_id: kitId });
  if (error) throw error;
  const r = Array.isArray(data) ? data[0] : undefined;
  if (!r) return null;
  return {
    totalComponents: r.total_components ?? 0,
    totalPieces: r.total_pieces ?? 0,
    totalWeightG: r.total_weight_g ?? 0,
    packagingExt: {
      lengthMm: r.packaging_ext_length_mm ?? null,
      widthMm: r.packaging_ext_width_mm ?? null,
      heightMm: r.packaging_ext_height_mm ?? null,
    },
    packagingInt: {
      lengthMm: r.packaging_int_length_mm ?? null,
      widthMm: r.packaging_int_width_mm ?? null,
      heightMm: r.packaging_int_height_mm ?? null,
    },
    packagingMaterial: r.packaging_material ?? null,
    packagingType: r.packaging_type ?? null,
    materials: (r.materials_list ?? []).filter(
      (m): m is string => typeof m === 'string' && m !== '',
    ),
    enrichmentComplete: r.enrichment_complete,
    enrichmentPct: Number(r.enrichment_pct ?? 0),
  };
}

export function useKitDimensionsSummary(kitId: string | undefined) {
  return useQuery({
    queryKey: [KIT_DIMENSIONS_QUERY_KEY, kitId],
    queryFn: () => fetchKitDimensionsSummary(kitId!),
    enabled: !!kitId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
