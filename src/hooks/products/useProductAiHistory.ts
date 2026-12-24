/**
 * Historico das geracoes de texto por IA de um produto (product_ai_history).
 * RPCs de leitura (INVOKER, EXECUTE authenticated; RLS auth_read_product_ai_history):
 *  - get_product_ai_history(p_product_id): versoes, da mais nova para a mais antiga;
 *  - compare_product_ai_versions(p_product_id, p_version_a, p_version_b): linhas campo/versao_a/versao_b.
 * Somente leitura: nada aqui escreve no banco.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const PRODUCT_AI_HISTORY_QUERY_KEY = 'product-ai-history';

export interface AiHistoryVersion {
  version: number;
  aiTitle: string | null;
  aiDescription: string | null;
  model: string | null;
  tokensUsed: number | null;
  generatedAt: string | null;
}

export interface AiVersionDiffRow {
  campo: string;
  versaoA: string | null;
  versaoB: string | null;
  differs: boolean;
}

export async function fetchProductAiHistory(productId: string): Promise<AiHistoryVersion[]> {
  const { data, error } = await supabase.rpc('get_product_ai_history', {
    p_product_id: productId,
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    version: r.version,
    aiTitle: r.ai_title ?? null,
    aiDescription: r.ai_description ?? null,
    model: r.model ?? null,
    tokensUsed: r.tokens_used ?? null,
    generatedAt: r.generated_at ?? null,
  }));
}

export async function fetchAiVersionDiff(
  productId: string,
  versionA: number,
  versionB: number,
): Promise<AiVersionDiffRow[]> {
  const { data, error } = await supabase.rpc('compare_product_ai_versions', {
    p_product_id: productId,
    p_version_a: versionA,
    p_version_b: versionB,
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    campo: r.campo,
    versaoA: r.versao_a ?? null,
    versaoB: r.versao_b ?? null,
    differs: (r.versao_a ?? null) !== (r.versao_b ?? null),
  }));
}

export function useProductAiHistory(productId: string | undefined) {
  return useQuery({
    queryKey: [PRODUCT_AI_HISTORY_QUERY_KEY, productId],
    queryFn: () => fetchProductAiHistory(productId!),
    enabled: !!productId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useProductAiVersionDiff(
  productId: string | undefined,
  versionA: number | null,
  versionB: number | null,
) {
  const ready = !!productId && versionA !== null && versionB !== null && versionA !== versionB;
  return useQuery({
    queryKey: [PRODUCT_AI_HISTORY_QUERY_KEY, 'diff', productId, versionA, versionB],
    queryFn: () => fetchAiVersionDiff(productId!, versionA!, versionB!),
    enabled: ready,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
