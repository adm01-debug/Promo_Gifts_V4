/**
 * useNotebookSpecs — leitura de `public.vw_product_notebook_complete`.
 *
 * POR QUE EXISTE: a view está em produção com `security_invoker=true` e
 * `SELECT` para `authenticated`, e nenhuma tela a consumia. Das 14 tabelas
 * que ela junta (formato, pauta, gramatura, cor do papel, encadernação, tipo
 * e material de capa, acabamento, features), 12 não eram lidas em nenhum
 * ponto do `src/` — o cadastro de caderno existia só no banco.
 *
 * `cost_price` existe na view mas vem mascarado (NULL) e por isso NÃO é
 * selecionado aqui: a tela não precisa de custo e não deve carregá-lo.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const NOTEBOOK_SPECS_QUERY_KEY = 'product-notebook-specs';
export const NOTEBOOK_SPECS_LIMIT = 1000;

const COLUMNS = [
  'product_id',
  'product_name',
  'sku',
  'is_active',
  'supplier_name',
  'format_name',
  'width_cm',
  'height_cm',
  'ruling_name',
  'weight_gsm',
  'weight_description',
  'paper_color_name',
  'sheet_count',
  'binding_name',
  'binding_color_name',
  'cover_type_name',
  'cover_material_name',
  'cover_finish_name',
  'is_eco_friendly',
  'manually_reviewed',
  'feature_names',
].join(',');

export interface NotebookSpecRow {
  product_id: string | null;
  product_name: string | null;
  sku: string | null;
  is_active: boolean | null;
  supplier_name: string | null;
  format_name: string | null;
  width_cm: number | string | null;
  height_cm: number | string | null;
  ruling_name: string | null;
  weight_gsm: number | null;
  weight_description: string | null;
  paper_color_name: string | null;
  sheet_count: number | null;
  binding_name: string | null;
  binding_color_name: string | null;
  cover_type_name: string | null;
  cover_material_name: string | null;
  cover_finish_name: string | null;
  is_eco_friendly: boolean | null;
  manually_reviewed: boolean | null;
  feature_names: string[] | null;
}

export interface UseNotebookSpecsResult {
  rows: NotebookSpecRow[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useNotebookSpecs(limit: number = NOTEBOOK_SPECS_LIMIT): UseNotebookSpecsResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [NOTEBOOK_SPECS_QUERY_KEY, limit],
    queryFn: async (): Promise<NotebookSpecRow[]> => {
      const { data: rowsData, error: queryError } = await supabase
        .from('vw_product_notebook_complete')
        .select(COLUMNS)
        .order('product_name', { ascending: true, nullsFirst: false })
        .limit(limit);
      if (queryError) throw new Error(queryError.message);
      return (rowsData ?? []) as unknown as NotebookSpecRow[];
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    rows: data ?? [],
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}
