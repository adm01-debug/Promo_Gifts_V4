/**
 * useCatalogTags — tags do catálogo e uso real.
 *
 * Único consumidor de `public.v_tags_public` (88 tags) e de
 * `public.v_product_tags_public` (50.634 vínculos) no `src/`.
 *
 * Os vínculos NÃO são trazidos linha a linha: são 50 mil registros e a tela só
 * precisa do total, então vêm por `count: 'exact', head: true` (contagem feita
 * no banco). A divergência por tag exigiria agregação por `tag_id`, que o
 * PostgREST não faz sem RPC; aqui ficamos no total, que já revela o desvio.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const CATALOG_TAGS_QUERY_KEY = 'catalog-tags-usage';

const TAGS_COLUMNS = 'id,name,slug,color_hex,description,usage_count';

export interface CatalogTagRow {
  id: string;
  name: string | null;
  slug: string | null;
  color_hex: string | null;
  description: string | null;
  usage_count: number | null;
}

export interface CatalogTagsData {
  tags: CatalogTagRow[];
  /** Total de linhas em `v_product_tags_public`, contado no banco. */
  vinculosReais: number;
}

export interface UseCatalogTagsResult {
  tags: CatalogTagRow[];
  vinculosReais: number;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useCatalogTags(): UseCatalogTagsResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [CATALOG_TAGS_QUERY_KEY],
    queryFn: async (): Promise<CatalogTagsData> => {
      const [tagsResponse, vinculosResponse] = await Promise.all([
        supabase
          .from('v_tags_public')
          .select(TAGS_COLUMNS)
          .order('usage_count', { ascending: false, nullsFirst: false })
          .returns<CatalogTagRow[]>(),
        supabase.from('v_product_tags_public').select('id', { count: 'exact', head: true }),
      ]);

      if (tagsResponse.error) throw new Error(tagsResponse.error.message);
      if (vinculosResponse.error) throw new Error(vinculosResponse.error.message);

      return {
        tags: tagsResponse.data ?? [],
        vinculosReais: vinculosResponse.count ?? 0,
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    tags: data?.tags ?? [],
    vinculosReais: data?.vinculosReais ?? 0,
    isLoading,
    error: error instanceof Error ? error : null,
    refetch: () => {
      refetch();
    },
  };
}
