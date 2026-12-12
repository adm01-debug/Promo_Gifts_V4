/**
 * Materiais considerados ecologicos (tabela eco_material_config).
 * Quando um produto recebe um desses materiais, o gatilho trg_auto_link_eco_material poe o
 * produto na categoria Ecologia e na data Dia do Meio Ambiente. A escrita e so de admin (RLS
 * emc_admin_insert/update); desligar = is_active=false, nunca DELETE (policy de DELETE e so dev).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const ECO_MATERIAL_QUERY_KEY = 'eco-material-config';

export interface EcoMaterialRow {
  materialId: string;
  name: string;
  /** Linha ativa em eco_material_config. */
  isEco: boolean;
  /** Existe linha em eco_material_config (mesmo desligada). */
  hasConfig: boolean;
  notes: string | null;
}

export interface EcoBackfillResult {
  produtosProcessados: number;
  linksCategoriaCriados: number;
  linksDataCriados: number;
}

export async function fetchEcoMaterials(): Promise<EcoMaterialRow[]> {
  const [materials, configs] = await Promise.all([
    supabase.from('material_types').select('id, name').eq('is_active', true).order('name'),
    supabase.from('eco_material_config').select('material_id, is_active, notes'),
  ]);
  if (materials.error) throw materials.error;
  if (configs.error) throw configs.error;

  const byMaterial = new Map((configs.data ?? []).map((c) => [c.material_id, c]));
  return (materials.data ?? []).map((m) => {
    const cfg = byMaterial.get(m.id);
    return {
      materialId: m.id,
      name: m.name,
      isEco: cfg?.is_active === true,
      hasConfig: cfg !== undefined,
      notes: cfg?.notes ?? null,
    };
  });
}

export function useEcoMaterials() {
  return useQuery({
    queryKey: [ECO_MATERIAL_QUERY_KEY],
    queryFn: fetchEcoMaterials,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useSetEcoMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { materialId: string; materialName: string; isEco: boolean }) => {
      if (vars.isEco) {
        const { error } = await supabase
          .from('eco_material_config')
          .upsert(
            { material_id: vars.materialId, material_name: vars.materialName, is_active: true },
            { onConflict: 'material_id' },
          );
        if (error) throw error;
        return;
      }
      const { error } = await supabase
        .from('eco_material_config')
        .update({ is_active: false })
        .eq('material_id', vars.materialId);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [ECO_MATERIAL_QUERY_KEY] });
    },
  });
}

export function useUpdateEcoMaterialNotes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { materialId: string; notes: string | null }) => {
      const { error } = await supabase
        .from('eco_material_config')
        .update({ notes: vars.notes })
        .eq('material_id', vars.materialId);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [ECO_MATERIAL_QUERY_KEY] });
    },
  });
}

/** Reaplica os vinculos Ecologia/Dia do Meio Ambiente aos produtos que ja tem material ecologico. */
export function useBackfillEcoLinks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<EcoBackfillResult> => {
      const { data, error } = await supabase.rpc('fn_backfill_eco_links');
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : undefined;
      return {
        produtosProcessados: row?.produtos_processados ?? 0,
        linksCategoriaCriados: row?.links_categoria_criados ?? 0,
        linksDataCriados: row?.links_data_criados ?? 0,
      };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['categories'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['product-marketing'] });
    },
  });
}
