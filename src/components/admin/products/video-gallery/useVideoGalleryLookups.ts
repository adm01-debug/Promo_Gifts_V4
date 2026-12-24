/**
 * Leituras auxiliares da galeria de vídeos do produto: variações, vínculos vídeo↔variação e
 * validação técnica (`video_validation_log`).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { dbInvoke } from '@/lib/db/postgrest';
import { logger } from '@/lib/logger';
import type { VariantLink, VideoVariant } from './types';
import { latestValidationByVideo, type VideoValidation } from './videoValidation';

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function useVideoVariants(productId?: string) {
  return useQuery<VideoVariant[]>({
    queryKey: ['product-variants-for-videos', productId],
    queryFn: async () => {
      let records: Record<string, unknown>[];
      try {
        const result = await dbInvoke<Record<string, unknown>>({
          table: 'product_variants',
          operation: 'select',
          select: 'id, name, color_name, color_hex, color_code',
          filters: { product_id: productId, is_active: true },
          limit: 200,
          orderBy: { column: 'name', ascending: true },
        });
        records = result.records;
      } catch {
        return [];
      }
      return records.map((r: Record<string, unknown>) => ({
        id: String(r.id),
        name: String(r.name ?? r.color_name ?? 'Variação'),
        color_name: textOrNull(r.color_name),
        color_hex: textOrNull(r.color_hex),
        supplier_code: r.color_code !== null ? String(r.color_code) : undefined,
      }));
    },
    enabled: !!productId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useVideoVariantLinks(productId?: string) {
  return useQuery<VariantLink[]>({
    queryKey: ['video-variant-links', productId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('video_variant_links')
        .select('*')
        .eq('product_id', productId || '');
      if (error) return [];
      return data || [];
    },
    enabled: !!productId,
    staleTime: 2 * 60 * 1000,
  });
}

/** Só o registro mais recente de cada vídeo. Falha é silenciosa (o selo some) para não travar a galeria. */
export function useVideoValidationMap(productId?: string) {
  return useQuery({
    queryKey: ['product-video-validation', productId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('video_validation_log')
        .select(
          'video_id, validation_status, is_valid, issues, recommendations, width_px, height_px, validated_at',
        )
        .eq('product_id', productId || '')
        .order('validated_at', { ascending: false });
      if (error) {
        logger.warn('[video-gallery] video_validation_log read failed:', error);
        return new Map<string, VideoValidation>();
      }
      return latestValidationByVideo(data ?? []);
    },
    enabled: !!productId,
    staleTime: 2 * 60 * 1000,
  });
}
