import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProductImageGallery } from '../useProductImageGallery';

const updates = vi.hoisted(() => [] as { values: unknown; id: string }[]);
const storageRemove = vi.hoisted(() => vi.fn());
const dbInvoke = vi.hoisted(() => vi.fn());

vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => ({
    update: (values: unknown) => ({
      eq: (_column: string, id: string) => {
        updates.push({ values, id });
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ remove: storageRemove }) } },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const A = 'https://x.test/storage/v1/object/public/personalization-images/p/a.png';
const B = 'https://x.test/storage/v1/object/public/personalization-images/p/b.png';

const abrir = async () => {
  const onChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(
    () => useProductImageGallery({ images: [A, B], onChange, folder: 'p', productId: 'prod-1' }),
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    },
  );
  await waitFor(() => expect(view.result.current.stats.total).toBe(2));
  return { view, onChange };
};

describe('galeria de imagens do produto', () => {
  beforeEach(() => {
    updates.length = 0;
    storageRemove.mockReset().mockResolvedValue({ error: null });
    dbInvoke.mockReset().mockImplementation(({ table }: { table: string }) =>
      Promise.resolve({
        records:
          table === 'product_images'
            ? [
                { id: 'img-a', url_cdn: A, is_primary: true },
                { id: 'img-b', url_cdn: B, is_primary: false },
              ]
            : [],
      }),
    );
  });

  it('remover desativa o registro e apaga o arquivo do armazenamento', async () => {
    const { view, onChange } = await abrir();

    await act(() => view.result.current.handleRemove(B));

    expect(onChange).toHaveBeenCalledWith([A]);
    expect(updates).toEqual([{ values: { is_active: false }, id: 'img-b' }]);
    expect(storageRemove).toHaveBeenCalledWith(['p/b.png']);
  });

  it('definir principal grava no banco e leva a imagem para a frente', async () => {
    const { view, onChange } = await abrir();

    await act(() => view.result.current.handleSetPrimary(B));

    expect(onChange).toHaveBeenCalledWith([B, A]);
    expect(updates).toEqual([
      { values: { is_primary: false }, id: 'img-a' },
      { values: { is_primary: true, display_order: 0 }, id: 'img-b' },
    ]);
  });
});
