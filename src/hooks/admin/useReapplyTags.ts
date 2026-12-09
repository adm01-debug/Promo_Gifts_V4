import { useCallback, useState } from 'react';
import { untypedRpc } from '@/lib/supabase-untyped';
import { sanitizeError } from '@/lib/security/sanitize-error';

/** Tamanho do lote enviado a `fn_admin_reapply_product_tags` (o banco limita a 1000). */
export const REAPPLY_BATCH_SIZE = 500;
/** Trava de segurança: ~8.000 produtos ativos / 500 = 16 lotes; 200 cobre o catálogo com folga. */
export const REAPPLY_MAX_BATCHES = 200;

export interface ReapplyProgress {
  processed: number;
  tagsAdded: number;
  errors: number;
  batches: number;
}

interface BatchResult {
  processed?: number;
  tags_added?: number;
  errors?: number;
  last_id?: string | null;
}

export class ReapplyForbiddenError extends Error {
  constructor() {
    super('Apenas administradores podem reaplicar as tags.');
    this.name = 'ReapplyForbiddenError';
  }
}

/**
 * Percorre o catálogo em lotes (paginando por `last_id`) até o lote vir incompleto.
 * Só adiciona tags; nunca remove.
 */
export async function reapplyAllProductTags(
  onProgress?: (progress: ReapplyProgress) => void,
  options: { onlyEmpty?: boolean; batchSize?: number } = {},
): Promise<ReapplyProgress> {
  const batchSize = options.batchSize ?? REAPPLY_BATCH_SIZE;
  const total: ReapplyProgress = { processed: 0, tagsAdded: 0, errors: 0, batches: 0 };
  let afterId: string | null = null;

  for (let i = 0; i < REAPPLY_MAX_BATCHES; i += 1) {
    const { data, error } = await untypedRpc('fn_admin_reapply_product_tags', {
      p_limit: batchSize,
      p_after_id: afterId,
      p_only_empty: options.onlyEmpty ?? false,
    });
    if (error) {
      if ((error as { code?: string }).code === '42501') throw new ReapplyForbiddenError();
      throw error;
    }
    const batch = (data ?? {}) as BatchResult;
    total.processed += batch.processed ?? 0;
    total.tagsAdded += batch.tags_added ?? 0;
    total.errors += batch.errors ?? 0;
    total.batches += 1;
    onProgress?.({ ...total });

    if (!batch.last_id || (batch.processed ?? 0) < batchSize) break;
    afterId = batch.last_id;
  }
  return total;
}

export function useReapplyTags() {
  const [progress, setProgress] = useState<ReapplyProgress | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (options?: { onlyEmpty?: boolean }) => {
    setIsRunning(true);
    setError(null);
    setProgress({ processed: 0, tagsAdded: 0, errors: 0, batches: 0 });
    try {
      const result = await reapplyAllProductTags(setProgress, options);
      setProgress(result);
      return result;
    } catch (e) {
      setError(e instanceof ReapplyForbiddenError ? e.message : sanitizeError(e));
      return null;
    } finally {
      setIsRunning(false);
    }
  }, []);

  return { run, progress, isRunning, error };
}
