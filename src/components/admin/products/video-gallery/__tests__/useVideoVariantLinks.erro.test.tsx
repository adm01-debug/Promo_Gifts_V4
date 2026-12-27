import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useVideoVariantLinks } from '../useVideoGalleryLookups';

const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => {
  const q = {
    select: () => q,
    order: () => q,
    eq: () => Promise.resolve({ data: null, error: new Error('sem permissão') }),
  };
  return { supabase: { from: () => q } };
});

describe('vínculos vídeo ↔ variação na galeria', () => {
  it('falha de leitura vira erro visível, não lista vazia', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useVideoVariantLinks('p-1'), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toastError).toHaveBeenCalledOnce();
  });
});
