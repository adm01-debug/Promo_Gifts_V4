/**
 * useProductsWithoutProperties — leitura de `public.vw_products_with_properties`.
 *
 * POR QUE EXISTE: a view está em produção com `security_invoker=true` e
 * `SELECT` para `authenticated`, e nenhuma tela a consumia. Produto com
 * `property_count = 0` não aparece em nenhum filtro por propriedade do site:
 * em 2026-12-07 eram 1.112 de 8.481.
 *
 * Os totais vêm por `count: 'exact', head: true` (o servidor conta, nada de
 * trazer 8.481 linhas com arrays para o navegador); só a lista acionável —
 * os sem propriedade — é materializada.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const PROPERTIES_GAP_QUERY_KEY = 'products-without-properties';
export const PROPERTIES_GAP_LIMIT = 500;

export interface ProductWithoutPropertiesRow {
  id: string | null;
  sku: string | null;
  supplier_reference: string | null;
  name: string | null;
}

export interface PropertiesGapSummary {
  total: number;
  semPropriedade: number;
  termicos: number;
  premium: number;
}

export interface UseProductsWithoutPropertiesResult {
  summary: PropertiesGapSummary | null;
  rows: ProductWithoutPropertiesRow[];
  truncada: boolean;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

async function contar(
  aplicar?: (q: ReturnType<typeof montarContagem>) => ReturnType<typeof montarContagem>,
): Promise<number> {
  const base = montarContagem();
  const { count, error } = await (aplicar ? aplicar(base) : base);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

function montarContagem() {
  return supabase.from('vw_products_with_properties').select('id', { count: 'exact', head: true });
}

export function useProductsWithoutProperties(
  limit: number = PROPERTIES_GAP_LIMIT,
): UseProductsWithoutPropertiesResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [PROPERTIES_GAP_QUERY_KEY, limit],
    queryFn: async () => {
      const [total, semPropriedade, termicos, premium] = await Promise.all([
        contar(),
        contar((q) => q.eq('property_count', 0)),
        contar((q) => q.eq('has_thermal_properties', true)),
        contar((q) => q.eq('has_premium_properties', true)),
      ]);

      const { data: rowsData, error: listError } = await supabase
        .from('vw_products_with_properties')
        .select('id,sku,supplier_reference,name')
        .eq('property_count', 0)
        .order('name', { ascending: true, nullsFirst: false })
        .limit(limit);
      if (listError) throw new Error(listError.message);

      return {
        summary: { total, semPropriedade, termicos, premium } satisfies PropertiesGapSummary,
        rows: (rowsData ?? []).map((row): ProductWithoutPropertiesRow => ({
          id: row.id,
          sku: row.sku,
          supplier_reference: row.supplier_reference,
          name: row.name,
        })),
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const rows = data?.rows ?? [];
  const summary = data?.summary ?? null;

  return {
    summary,
    rows,
    truncada: summary !== null && summary.semPropriedade > rows.length,
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}
