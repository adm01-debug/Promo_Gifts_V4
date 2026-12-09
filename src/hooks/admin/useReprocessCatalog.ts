/**
 * useReprocessCatalog — reprocessa o catálogo existente com as automações que hoje só rodam no INSERT.
 *
 * Liga as RPCs `reprocess_all_automations`, `reprocess_all_products` e `reprocess_product_materials`
 * (migration 20261209210100: só admin, lote máx 500, paginadas por id via `p_after_id`/`next_cursor`).
 * O laço roda lote a lote até a fila acabar (ou a pessoa parar) e soma os contadores de cada lote.
 */
import { useCallback, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import { runBatches, type BatchEndReason } from '@/lib/batch-runner';

export type ReprocessAction = 'automations' | 'materials' | 'products';

export const REPROCESS_DEFAULT_BATCH = 100;
export const REPROCESS_MAX_BATCH = 500;

interface ActionConfig {
  label: string;
  /** Contadores devolvidos pela RPC, na ordem de exibição. */
  counters: ReadonlyArray<{ key: string; label: string }>;
  /** A ação só olha produtos de um fornecedor (a pessoa precisa escolher). */
  requiresSupplier: boolean;
  supportsForce: boolean;
}

export const REPROCESS_ACTIONS: Record<ReprocessAction, ActionConfig> = {
  automations: {
    label: 'Automações (tags, propriedades, ECO, feminino, datas)',
    counters: [
      { key: 'processed', label: 'Produtos processados' },
      { key: 'tags_linked', label: 'Tags vinculadas' },
      { key: 'properties_linked', label: 'Propriedades vinculadas' },
      { key: 'eco_marked', label: 'Selo ECO' },
      { key: 'feminine_marked', label: 'Selo Feminino' },
      { key: 'dates_linked', label: 'Datas comemorativas' },
    ],
    requiresSupplier: false,
    supportsForce: false,
  },
  products: {
    label: 'Classificar + materiais + preço',
    counters: [
      { key: 'processed', label: 'Produtos processados' },
      { key: 'classified', label: 'Classificados' },
      { key: 'materials_linked', label: 'Materiais vinculados' },
      { key: 'prices_calculated', label: 'Preços calculados' },
      { key: 'errors', label: 'Erros' },
    ],
    requiresSupplier: false,
    supportsForce: true,
  },
  materials: {
    label: 'Só materiais dos produtos sem material',
    counters: [
      { key: 'processed', label: 'Produtos processados' },
      { key: 'materials_linked', label: 'Materiais vinculados' },
    ],
    requiresSupplier: true,
    supportsForce: false,
  },
};

export interface ReprocessParams {
  action: ReprocessAction;
  supplierId: string | null;
  batchSize: number;
  force: boolean;
}

export type ReprocessTotals = Record<string, number>;

export interface ReprocessBatch {
  counters: ReprocessTotals;
  nextCursor: string | null;
  processed: number;
}

export interface ReprocessProgress {
  batches: number;
  totals: ReprocessTotals;
  /** products_with_materials: foto do fim (não soma entre lotes). */
  productsWithMaterials: number | null;
}

export interface ReprocessRunResult extends ReprocessProgress {
  reason: BatchEndReason;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Limita o lote ao teto do servidor (500) e ao mínimo de 1. */
export function clampBatchSize(value: number): number {
  if (!Number.isFinite(value)) return REPROCESS_DEFAULT_BATCH;
  return Math.min(Math.max(Math.trunc(value), 1), REPROCESS_MAX_BATCH);
}

/** A RPC é `RETURNS TABLE`: o PostgREST devolve uma lista com 1 linha. */
export function parseReprocessBatch(action: ReprocessAction, raw: unknown): ReprocessBatch {
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!isRecord(row) || typeof row.processed !== 'number') {
    throw new Error('Resposta inesperada da função de reprocessamento.');
  }
  const counters: ReprocessTotals = {};
  for (const { key } of REPROCESS_ACTIONS[action].counters) {
    const value = row[key];
    counters[key] = typeof value === 'number' ? value : 0;
  }
  if (typeof row.products_with_materials === 'number') {
    counters.products_with_materials = row.products_with_materials;
  }
  // `processed` do laço = produtos vistos no lote (sucessos + erros): um lote em que todos deram erro
  // ainda tem cursor e não pode encerrar a fila como se estivesse vazia.
  const failed = typeof row.errors === 'number' ? row.errors : 0;
  return {
    counters,
    nextCursor: typeof row.next_cursor === 'string' ? row.next_cursor : null,
    processed: row.processed + failed,
  };
}

function buildArgs(params: ReprocessParams, afterId: string | null): Record<string, unknown> {
  const args: Record<string, unknown> = {
    p_batch_size: clampBatchSize(params.batchSize),
    p_supplier_id: params.supplierId,
    p_after_id: afterId,
  };
  if (REPROCESS_ACTIONS[params.action].supportsForce) args.p_force_reclassify = params.force;
  return args;
}

export async function callReprocessBatch(
  params: ReprocessParams,
  afterId: string | null,
): Promise<ReprocessBatch> {
  const args = buildArgs(params, afterId);
  // Nomes literais em cada ramo (sem despacho dinâmico): o gate check-supabase-reference-catalog
  // só valida referências literais.
  const { data, error } =
    params.action === 'automations'
      ? await untypedRpc('reprocess_all_automations', args)
      : params.action === 'products'
        ? await untypedRpc('reprocess_all_products', args)
        : await untypedRpc('reprocess_product_materials', args);
  if (error) throw new Error(error.message);
  return parseReprocessBatch(params.action, data);
}

/** Produtos ativos sem categoria: o tamanho da fila de "Classificar + materiais + preço". */
export function useProductsWithoutCategoryCount() {
  return useQuery({
    queryKey: ['reprocess-catalog', 'products-without-category'] as const,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .is('category_id', null)
        .eq('is_deleted', false);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
  });
}

export function useReprocessSuppliers() {
  return useQuery({
    queryKey: ['reprocess-catalog', 'suppliers'] as const,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<Array<{ id: string; name: string }>> => {
      const { data, error } = await supabase.from('suppliers').select('id, name').order('name');
      if (error) throw new Error(error.message);
      return (data ?? []).map((s) => ({ id: s.id, name: s.name }));
    },
  });
}

const EMPTY_PROGRESS: ReprocessProgress = { batches: 0, totals: {}, productsWithMaterials: null };

export function useReprocessCatalog() {
  const stopRef = useRef(false);
  const [progress, setProgress] = useState<ReprocessProgress>(EMPTY_PROGRESS);

  const run = useMutation({
    mutationFn: async (params: ReprocessParams): Promise<ReprocessRunResult> => {
      stopRef.current = false;
      setProgress(EMPTY_PROGRESS);
      const totals: ReprocessTotals = {};
      let productsWithMaterials: number | null = null;
      let batches = 0;
      const outcome = await runBatches({
        fetchBatch: (cursor) => callReprocessBatch(params, cursor),
        shouldStop: () => stopRef.current,
        onBatch: (step, batchNumber) => {
          batches = batchNumber;
          for (const [key, value] of Object.entries(step.counters)) {
            if (key === 'products_with_materials') productsWithMaterials = value;
            else totals[key] = (totals[key] ?? 0) + value;
          }
          setProgress({ batches, totals: { ...totals }, productsWithMaterials });
        },
      });
      return { batches, totals, productsWithMaterials, reason: outcome.reason };
    },
  });

  const stop = useCallback(() => {
    stopRef.current = true;
  }, []);

  return { run, progress, stop };
}
