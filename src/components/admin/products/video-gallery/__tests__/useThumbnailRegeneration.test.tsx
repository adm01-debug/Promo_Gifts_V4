import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useThumbnailRegeneration } from '../useThumbnailRegeneration';
import type { ExternalVideo } from '../types';

const { toast, resolveStorageUrl } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  resolveStorageUrl: vi.fn(),
}));

vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/storage/signed-url', () => ({ resolveStorageUrl }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: vi.fn() } } }));
vi.mock('@/lib/supabase-untyped', () => ({ untypedFrom: vi.fn() }));

const video = (id: string) =>
  ({ id, url_original: `https://x/${id}.mp4`, url_thumbnail: null }) as ExternalVideo;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('useThumbnailRegeneration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resolveStorageUrl.mockResolvedValue('https://assinada/v.mp4');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  });

  it('baixa o vídeo pela URL assinada', async () => {
    const { result } = renderHook(() => useThumbnailRegeneration('p1', []), { wrapper });

    await act(() => result.current.regenerateThumbnail(video('a')));

    expect(resolveStorageUrl).toHaveBeenCalledWith('https://x/a.mp4');
    expect(fetch).toHaveBeenCalledWith('https://assinada/v.mp4');
  });

  it('avisa com erro quando todo o lote falha, sem contar sucesso', async () => {
    const videos = [video('a'), video('b')];
    const { result } = renderHook(() => useThumbnailRegeneration('p1', videos), { wrapper });

    await act(() => result.current.bulkRegenerateThumbnails());

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error.mock.calls[0]?.[0]).toContain('Nenhuma thumbnail foi gerada');
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.isBulkRegenerating).toBe(false);
  });
});
