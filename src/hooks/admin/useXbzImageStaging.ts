/**
 * Contagem da esteira de imagens da galeria XBZ (`xbz_gallery_staging`, por status).
 *
 * `fn_xbz_run_image_cycle` colhe/despacha o lote para o Cloudflare Images; sem esta leitura
 * ninguém via se a fila drena (pendentes → enviando → enviadas) ou se há erro. A tabela só
 * é legível por admin (policy `admin_read_xbz_gallery_staging`): para não-admin as contagens
 * vêm zeradas, e a tela que usa este hook já é de /admin.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const XBZ_STAGING_STATUSES = ['pending', 'uploading', 'uploaded', 'error'] as const;
export type XbzStagingStatus = (typeof XBZ_STAGING_STATUSES)[number];

export type XbzStagingCounts = Record<XbzStagingStatus, number> & { total: number };

/** Soma o total a partir das contagens por status (sem consulta extra). */
export function buildXbzStagingCounts(
  byStatus: Record<XbzStagingStatus, number>,
): XbzStagingCounts {
  const total = XBZ_STAGING_STATUSES.reduce((acc, s) => acc + (byStatus[s] || 0), 0);
  return { ...byStatus, total };
}

export async function fetchXbzStagingCounts(): Promise<XbzStagingCounts> {
  const results = await Promise.all(
    XBZ_STAGING_STATUSES.map(async (status) => {
      const { count, error } = await supabase
        .from('xbz_gallery_staging')
        .select('id', { count: 'exact', head: true })
        .eq('status', status);
      if (error) throw error;
      return [status, count ?? 0] as const;
    }),
  );
  const byStatus: Record<XbzStagingStatus, number> = {
    pending: 0,
    uploading: 0,
    uploaded: 0,
    error: 0,
  };
  for (const [status, count] of results) byStatus[status] = count;
  return buildXbzStagingCounts(byStatus);
}

export function useXbzImageStaging() {
  return useQuery<XbzStagingCounts>({
    queryKey: ['xbz-gallery-staging-counts'],
    queryFn: fetchXbzStagingCounts,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}
