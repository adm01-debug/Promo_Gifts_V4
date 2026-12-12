/**
 * Contadores da fila de importação de vídeos por fornecedor (`fn_video_queue_stats`).
 *
 * A fila (`video_import_queue`) é movida por crons (video-recover-stuck, video-botcheck-heal),
 * mas nenhuma tela mostrava quantos vídeos faltam ou falharam. A função é SECURITY INVOKER:
 * a leitura vale a RLS `auth_read_video_import_queue` (authenticated) e devolve 1 linha.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

/** Valores de `video_import_queue.source_supplier` (medido ao vivo). */
export const VIDEO_QUEUE_SUPPLIERS = [
  { value: 'SPOT', label: 'Spot' },
  { value: 'asia', label: 'Asia Import' },
  { value: 'xbz', label: 'XBZ' },
  { value: 'somarcas', label: 'Só Marcas' },
] as const;

export const DEFAULT_VIDEO_QUEUE_SUPPLIER = 'SPOT';

export interface VideoQueueStats {
  total: number;
  pending: number;
  downloading: number;
  uploading: number;
  done: number;
  linked: number;
  errorCount: number;
  /** Quantos `product_videos` já existem para o fornecedor. */
  productsLinked: number;
}

type StatsRow = {
  total: number | null;
  pending: number | null;
  downloading: number | null;
  uploading: number | null;
  done: number | null;
  linked: number | null;
  error_count: number | null;
  products_linked: number | null;
};

/** bigint pode chegar como string em alguns drivers: normaliza para número. */
function toCount(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** A RPC devolve `TABLE(...)` (array de 1 linha); linha ausente vira fila vazia. */
export function mapVideoQueueStats(rows: StatsRow[] | null | undefined): VideoQueueStats {
  const row = rows?.[0];
  return {
    total: toCount(row?.total),
    pending: toCount(row?.pending),
    downloading: toCount(row?.downloading),
    uploading: toCount(row?.uploading),
    done: toCount(row?.done),
    linked: toCount(row?.linked),
    errorCount: toCount(row?.error_count),
    productsLinked: toCount(row?.products_linked),
  };
}

export async function fetchVideoQueueStats(supplier: string): Promise<VideoQueueStats> {
  const { data, error } = await supabase.rpc('fn_video_queue_stats', { p_supplier: supplier });
  if (error) throw error;
  return mapVideoQueueStats(data);
}

export function useVideoQueueStats(supplier: string = DEFAULT_VIDEO_QUEUE_SUPPLIER) {
  return useQuery<VideoQueueStats>({
    queryKey: ['video-queue-stats', supplier],
    queryFn: () => fetchVideoQueueStats(supplier),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}
