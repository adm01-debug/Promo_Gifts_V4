/**
 * useBackfillAttributes — completa cor, capacidade e medidas VAZIAS dos produtos a partir do nome.
 *
 * Chama a RPC `fn_backfill_product_attributes_safe` (migration 20261209020000: só admin, só preenche
 * campo vazio, paginada por id). Simular (p_dry_run) olha o primeiro lote sem gravar; aplicar percorre
 * os lotes seguindo `next_cursor`, com progresso e botão parar, e ao fim invalida `['catalog-quality']`.
 */
import { useCallback, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { runBatches, type BatchEndReason } from '@/lib/batch-runner';

export const BACKFILL_BATCH_SIZE = 100;

export interface BackfillSample {
  name: string;
  colors: string[];
  capacity_ml: number | null;
  weight_g: number | null;
}

export interface BackfillBatch {
  processed: number;
  updated: number;
  dryRun: boolean;
  sample: BackfillSample[];
  nextCursor: string | null;
}

export interface BackfillProgress {
  batches: number;
  processed: number;
  updated: number;
}

export interface BackfillRunResult extends BackfillProgress {
  reason: BatchEndReason;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function toNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseSample(raw: unknown): BackfillSample[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((row) => ({
    name: typeof row.name === 'string' ? row.name : '',
    colors: Array.isArray(row.colors)
      ? row.colors.filter((c): c is string => typeof c === 'string')
      : [],
    capacity_ml: toNumberOrNull(row.capacity_ml),
    weight_g: toNumberOrNull(row.weight_g),
  }));
}

/** Valida a forma do `jsonb` devolvido pela RPC (sem asserção de tipo). */
export function parseBackfillBatch(raw: unknown): BackfillBatch {
  if (!isRecord(raw) || typeof raw.processed !== 'number' || typeof raw.updated !== 'number') {
    throw new Error('Resposta inesperada da função de preenchimento por nome.');
  }
  return {
    processed: raw.processed,
    updated: raw.updated,
    dryRun: raw.dry_run === true,
    sample: parseSample(raw.sample),
    nextCursor: typeof raw.next_cursor === 'string' ? raw.next_cursor : null,
  };
}

export async function callBackfillBatch(params: {
  dryRun: boolean;
  afterId: string | null;
}): Promise<BackfillBatch> {
  const { data, error } = await untypedRpc('fn_backfill_product_attributes_safe', {
    p_batch_size: BACKFILL_BATCH_SIZE,
    p_dry_run: params.dryRun,
    p_after_id: params.afterId,
  });
  if (error) throw new Error(error.message);
  return parseBackfillBatch(data);
}

const EMPTY_PROGRESS: BackfillProgress = { batches: 0, processed: 0, updated: 0 };

export function useBackfillAttributes() {
  const queryClient = useQueryClient();
  const stopRef = useRef(false);
  const [progress, setProgress] = useState<BackfillProgress>(EMPTY_PROGRESS);

  const simulate = useMutation({
    mutationFn: () => callBackfillBatch({ dryRun: true, afterId: null }),
  });

  const apply = useMutation({
    mutationFn: async (): Promise<BackfillRunResult> => {
      stopRef.current = false;
      setProgress(EMPTY_PROGRESS);
      const total: BackfillProgress = { ...EMPTY_PROGRESS };
      const outcome = await runBatches({
        fetchBatch: (cursor) => callBackfillBatch({ dryRun: false, afterId: cursor }),
        shouldStop: () => stopRef.current,
        onBatch: (step, batchNumber) => {
          total.batches = batchNumber;
          total.processed += step.processed;
          total.updated += step.updated;
          setProgress({ ...total });
        },
      });
      return { ...total, reason: outcome.reason };
    },
    // Mesmo com erro no meio, os lotes já gravados mudaram a cobertura.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['catalog-quality'] }),
  });

  const stop = useCallback(() => {
    stopRef.current = true;
  }, []);

  return { simulate, apply, progress, stop };
}
