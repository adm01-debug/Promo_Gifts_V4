/**
 * useCategoryHealth — leitura das RPCs `fn_categories_health_check()` e
 * `fn_audit_category_health()`.
 *
 * As duas existem no banco desde o módulo de categorias e não tinham nenhum
 * consumidor no `src/`: a primeira roda 10 verificações estruturais da árvore
 * (órfãos, contadores fora de sincronia, slug duplicado, referência circular)
 * e a segunda classifica cada categoria em ativa / vazia / navegação / tag
 * institucional, com a ação recomendada.
 *
 * Nenhuma das duas recebe argumento e nenhuma escreve: são só leitura.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const CATEGORY_HEALTH_QUERY_KEY = 'category-health-audit';

export interface CategoryStructuralCheck {
  check_id: number | null;
  check_name: string | null;
  /** 'PASS' ou 'FAIL'. */
  result: string | null;
  details: string | null;
  affected_rows: number | string | null;
}

export interface CategoryHealthRow {
  categoria_id: string;
  categoria_nome: string | null;
  nivel: number | null;
  /** 'ativa' | 'vazia' | 'navegacao' | 'tag_institucional'. */
  tipo: string | null;
  produtos_main: number | null;
  produtos_pca: number | null;
  descendentes: number | null;
  acao_recomendada: string | null;
}

export interface CategoryHealthData {
  checks: CategoryStructuralCheck[];
  categorias: CategoryHealthRow[];
}

export interface UseCategoryHealthResult extends CategoryHealthData {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useCategoryHealth(): UseCategoryHealthResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [CATEGORY_HEALTH_QUERY_KEY],
    queryFn: async (): Promise<CategoryHealthData> => {
      const [checksResponse, categoriasResponse] = await Promise.all([
        supabase.rpc('fn_categories_health_check'),
        supabase.rpc('fn_audit_category_health'),
      ]);

      if (checksResponse.error) throw new Error(checksResponse.error.message);
      if (categoriasResponse.error) throw new Error(categoriasResponse.error.message);

      return {
        checks: (checksResponse.data ?? []) as unknown as CategoryStructuralCheck[],
        categorias: (categoriasResponse.data ?? []) as unknown as CategoryHealthRow[],
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    checks: data?.checks ?? [],
    categorias: data?.categorias ?? [],
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}
