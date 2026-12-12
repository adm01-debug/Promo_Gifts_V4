/**
 * useProductCompositions — leitura de `public.v_product_compositions_public`.
 *
 * É a única porta da aplicação para essa view. São 8.047 produtos, então a
 * tela NÃO carrega tudo: os três totais vêm por `count: 'exact', head: true`
 * (a contagem roda no banco e a resposta não traz linha nenhuma) e só o
 * grupo acionável — produtos com material cadastrado cuja composição não
 * fecha 100% — é materializado, do desvio maior para o menor.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const PRODUCT_COMPOSITIONS_QUERY_KEY = 'product-compositions-audit';
export const PRODUCT_COMPOSITIONS_LIMIT = 250;

const COLUMNS = 'product_id,product_name,total_materials,total_percentage,materials_detail';

export interface CompositionMaterial {
  material_id?: string | null;
  material_name?: string | null;
  group_name?: string | null;
  part?: string | null;
  /** PostgREST devolve `numeric` como string. */
  percentage?: number | string | null;
}

export interface ProductCompositionRow {
  product_id: string;
  product_name: string | null;
  total_materials: number | string | null;
  /** PostgREST devolve `numeric` como string. */
  total_percentage: number | string | null;
  /** Coluna `json[]`: pode chegar como objeto ou como string JSON. */
  materials_detail: unknown[] | null;
}

export interface ProductCompositionsData {
  /** Produtos com material cadastrado cuja soma não fecha 100%. */
  rows: ProductCompositionRow[];
  /** Total de produtos na view. */
  total: number;
  /** Produtos cuja composição fecha exatamente 100%. */
  somaCorreta: number;
  /** Produtos sem nenhum material cadastrado. */
  semMaterial: number;
  /**
   * Total de produtos com material cadastrado e soma inválida (diferente de
   * 100 ou em branco), mesmo além do limite carregado.
   */
  somaInvalida: number;
}

export interface UseProductCompositionsResult extends ProductCompositionsData {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  truncada: boolean;
}

/** jsonb chega como `Json`: o guard troca o cast por checagem na borda. */
function isCompositionMaterial(value: unknown): value is CompositionMaterial {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normaliza um item de `materials_detail`, que pode vir como string JSON. */
export function lerMaterial(item: unknown): CompositionMaterial | null {
  if (item === null || item === undefined) return null;
  if (typeof item === 'string') {
    try {
      const parsed: unknown = JSON.parse(item);
      return isCompositionMaterial(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (isCompositionMaterial(item)) return item;
  return null;
}

export function useProductCompositions(
  limit: number = PRODUCT_COMPOSITIONS_LIMIT,
): UseProductCompositionsResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [PRODUCT_COMPOSITIONS_QUERY_KEY, limit],
    queryFn: async (): Promise<ProductCompositionsData> => {
      const [rowsResponse, totalResponse, somaCorretaResponse, semMaterialResponse] =
        await Promise.all([
          supabase
            .from('v_product_compositions_public')
            .select(COLUMNS, { count: 'exact' })
            // `neq` sozinho descarta NULL (lógica de três valores do SQL) e
            // esconderia os 7 produtos que têm material cadastrado mas estão
            // com o percentual em branco. O `or` traz os dois defeitos.
            .or('total_percentage.neq.100,total_percentage.is.null')
            .gt('total_materials', 0)
            .order('total_percentage', { ascending: false, nullsFirst: false })
            .limit(limit),
          supabase
            .from('v_product_compositions_public')
            .select('product_id', { count: 'exact', head: true }),
          supabase
            .from('v_product_compositions_public')
            .select('product_id', { count: 'exact', head: true })
            .eq('total_percentage', 100),
          supabase
            .from('v_product_compositions_public')
            .select('product_id', { count: 'exact', head: true })
            .eq('total_materials', 0),
        ]);

      if (rowsResponse.error) throw new Error(rowsResponse.error.message);
      if (totalResponse.error) throw new Error(totalResponse.error.message);
      if (somaCorretaResponse.error) throw new Error(somaCorretaResponse.error.message);
      if (semMaterialResponse.error) throw new Error(semMaterialResponse.error.message);

      const rows: ProductCompositionRow[] = rowsResponse.data ?? [];

      return {
        rows,
        total: totalResponse.count ?? 0,
        somaCorreta: somaCorretaResponse.count ?? 0,
        semMaterial: semMaterialResponse.count ?? 0,
        somaInvalida: rowsResponse.count ?? rows.length,
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const rows = data?.rows ?? [];

  return {
    rows,
    total: data?.total ?? 0,
    somaCorreta: data?.somaCorreta ?? 0,
    semMaterial: data?.semMaterial ?? 0,
    somaInvalida: data?.somaInvalida ?? 0,
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
    truncada: rows.length >= limit,
  };
}
