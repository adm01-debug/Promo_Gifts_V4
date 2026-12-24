/**
 * runBatches — laço de lotes por cursor (keyset) para as RPCs de backfill do catálogo
 * (fn_backfill_product_attributes_safe, reprocess_*). Cada lote devolve `nextCursor`;
 * o laço termina quando o cursor some (fila acabou), quando um lote não processa nada,
 * quando a pessoa para, ou no teto de segurança de lotes.
 */
export interface BatchStep {
  /** Quantos produtos o lote processou. */
  processed: number;
  /** Cursor do próximo lote; null = fila acabou. */
  nextCursor: string | null;
}

export type BatchEndReason = 'completed' | 'max-batches' | 'stopped';

export interface RunBatchesOptions<T extends BatchStep> {
  fetchBatch: (cursor: string | null) => Promise<T>;
  onBatch?: (step: T, batchNumber: number) => void;
  shouldStop?: () => boolean;
  /** Teto de segurança contra laço infinito (padrão 2000 lotes). */
  maxBatches?: number;
}

export interface RunBatchesResult {
  batches: number;
  reason: BatchEndReason;
}

export async function runBatches<T extends BatchStep>({
  fetchBatch,
  onBatch,
  shouldStop,
  maxBatches = 2000,
}: RunBatchesOptions<T>): Promise<RunBatchesResult> {
  let cursor: string | null = null;
  let batches = 0;
  while (batches < maxBatches) {
    if (shouldStop?.()) return { batches, reason: 'stopped' };
    const step = await fetchBatch(cursor);
    batches += 1;
    onBatch?.(step, batches);
    if (step.processed === 0 || step.nextCursor === null || step.nextCursor === cursor) {
      return { batches, reason: 'completed' };
    }
    cursor = step.nextCursor;
  }
  return { batches, reason: 'max-batches' };
}
