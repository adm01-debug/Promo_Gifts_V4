import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { resolveStorageUrl } from '@/lib/storage/signed-url';
import { untypedFrom } from '@/lib/supabase-untyped';
import { extractThumbnailFromVideo, type ExternalVideo } from './types';

export function useThumbnailRegeneration(productId: string | undefined, videos: ExternalVideo[]) {
  const queryClient = useQueryClient();
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [isBulkRegenerating, setIsBulkRegenerating] = useState(false);

  /** Devolve a mensagem de erro, ou `null` quando a thumbnail foi gravada. */
  const generate = useCallback(
    async (video: ExternalVideo): Promise<string | null> => {
      const videoUrl = video.url_original || video.url_stream;
      if (!videoUrl || !productId) return 'URL do vídeo não disponível';
      setRegeneratingId(video.id);
      try {
        const resolvedUrl = await resolveStorageUrl(videoUrl);
        if (!resolvedUrl) throw new Error('Falha ao assinar o video');
        const response = await fetch(resolvedUrl);
        if (!response.ok) throw new Error('Falha ao baixar vídeo');
        const blob = await response.blob();
        const file = new File([blob], 'video.mp4', { type: blob.type || 'video/mp4' });
        const thumbBlob = await extractThumbnailFromVideo(file);
        if (!thumbBlob) return 'Não foi possível extrair frame';
        const baseName = `${Date.now()}-${Math.random().toString(36).substring(7)}`;
        const thumbPath = `thumbnails/${productId}/${baseName}.jpg`;
        const { data: td, error: te } = await supabase.storage
          .from('product-videos')
          .upload(thumbPath, thumbBlob, {
            contentType: 'image/jpeg',
            cacheControl: '86400',
            upsert: false,
          });
        if (te || !td) return 'Erro ao salvar thumbnail';
        const { data: tu } = supabase.storage.from('product-videos').getPublicUrl(td.path);
        const { error: updateError } = await untypedFrom('product_videos')
          .update({ url_thumbnail: tu.publicUrl })
          .eq('id', video.id);
        if (updateError) throw new Error(updateError.message || 'Erro ao salvar thumbnail');
        queryClient.invalidateQueries({ queryKey: ['product-videos-ext', productId] });
        return null;
      } catch (err: unknown) {
        return `Erro ao regenerar thumbnail: ${err instanceof Error ? err.message : 'desconhecido'}`;
      } finally {
        setRegeneratingId(null);
      }
    },
    [productId, queryClient],
  );

  const regenerateThumbnail = useCallback(
    async (video: ExternalVideo) => {
      const failure = await generate(video);
      if (failure) toast.error(failure);
      else toast.success('Thumbnail regenerada!');
    },
    [generate],
  );

  const bulkRegenerateThumbnails = useCallback(async () => {
    const withoutThumb = videos.filter(
      (v) => !v.url_thumbnail && !v.source_youtube_id && (v.url_original || v.url_stream),
    );
    if (withoutThumb.length === 0) {
      toast.info('Todos os vídeos já possuem thumbnail');
      return;
    }
    setIsBulkRegenerating(true);
    const failures: string[] = [];
    for (const video of withoutThumb) {
      const failure = await generate(video);
      if (failure) failures.push(failure);
    }
    setIsBulkRegenerating(false);
    const successCount = withoutThumb.length - failures.length;
    if (successCount === 0) {
      toast.error(`Nenhuma thumbnail foi gerada. ${failures[0] ?? ''}`.trim());
    } else if (failures.length > 0) {
      toast.warning(`${successCount} thumbnail(s) regenerada(s); ${failures.length} falharam`);
    } else {
      toast.success(`${successCount} thumbnail(s) regenerada(s)`);
    }
  }, [videos, generate]);

  return { regeneratingId, isBulkRegenerating, regenerateThumbnail, bulkRegenerateThumbnails };
}
