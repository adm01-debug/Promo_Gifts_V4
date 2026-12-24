/**
 * useStockFreshness (P0 #44)
 *
 * Devolve, por variante, a data real da última sincronização de estoque com o
 * fornecedor — `variant_supplier_sources.stock_synced_at` (Ouro), via RPC
 * `fn_variant_stock_freshness` (migration 20261220192000; antes lia o Bronze).
 *
 * Não usa `pv.last_sync_at` nem `products.last_stock_update_at`: os dois são
 * carimbados com `now()` pelo enriquecimento e ficam "frescos" mesmo com o
 * fornecedor parado há meses (ver o cabeçalho da migration).
 *
 * Cache de 10 min: a idade muda em dias, não em segundos. Variantes sem carimbo
 * no Ouro (ex.: XBZ ainda não carimbada, fornecedor manual) ficam fora do Map e o
 * badge cai em "sem informação" (`unknown`), nunca em "fresco".
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { untypedRpc } from '@/lib/supabase-untyped';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const log = createClientLogger('products.stock-freshness');

const MAX_IDS_PER_CALL = 300;
const STALE_MS = 10 * 60 * 1000;

interface FreshnessRow {
  variant_id: string;
  stock_synced_at: string;
}

/** Map<variantId, ISO stock_synced_at>. */
export type StockFreshnessByVariant = ReadonlyMap<string, string>;

/** Narrowing sem asserção de tipo: descarta linha que não tenha os dois campos string. */
function toFreshnessRows(data: unknown): FreshnessRow[] {
  if (!Array.isArray(data)) return [];
  const rows: FreshnessRow[] = [];
  for (const row of data) {
    if (row === null || typeof row !== 'object') continue;
    const record: Record<string, unknown> = Object.fromEntries(Object.entries(row));
    const variantId = record.variant_id;
    const syncedAt = record.stock_synced_at;
    if (typeof variantId === 'string' && variantId && typeof syncedAt === 'string' && syncedAt) {
      rows.push({ variant_id: variantId, stock_synced_at: syncedAt });
    }
  }
  return rows;
}

export async function fetchStockFreshness(
  variantIds: readonly string[],
): Promise<StockFreshnessByVariant> {
  const result = new Map<string, string>();
  const ids = [...new Set(variantIds.filter(Boolean))];
  if (ids.length === 0) return result;

  for (let i = 0; i < ids.length; i += MAX_IDS_PER_CALL) {
    const chunk = ids.slice(i, i + MAX_IDS_PER_CALL);
    const { data, error } = await untypedRpc('fn_variant_stock_freshness', {
      p_variant_ids: chunk,
    });

    if (error) {
      // Nunca propaga: o badge é informação acessória, não pode derrubar a
      // vitrine. O util trata ausência como "sem informação".
      log.warn('fn_variant_stock_freshness falhou', { message: error.message, ids: chunk.length });
      return result;
    }

    for (const row of toFreshnessRows(data)) {
      result.set(row.variant_id, row.stock_synced_at);
    }
  }

  return result;
}

export function useStockFreshness(variantIds: readonly string[]) {
  const ids = useMemo(() => [...new Set(variantIds.filter(Boolean))].sort(), [variantIds]);
  const key = ids.join(',');

  const query = useQuery({
    queryKey: ['products', 'stock-freshness', key],
    enabled: ids.length > 0,
    staleTime: STALE_MS,
    refetchOnWindowFocus: false,
    queryFn: () => fetchStockFreshness(ids),
  });

  return {
    freshnessByVariant: query.data ?? new Map<string, string>(),
    isLoading: query.isLoading,
    // Só é "indisponível" quando a RPC falha; ausência de linha é caso legítimo.
    isUnavailable: query.isError,
  };
}
