/** Marcas de gravação: lê a linha do produto (ou o padrão) e grava com upsert por product_id. */
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null,
  upsert: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: h.toastError } }));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => ({
    select: () => ({
      eq: () => ({ maybeSingle: () => Promise.resolve({ data: h.row, error: null }) }),
    }),
    upsert: (payload: unknown, opts: unknown) => {
      h.upsert(payload, opts);
      return Promise.resolve({ error: null });
    },
  }),
}));

import { useProductPrintAttributes } from '../useProductPrintAttributes';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('useProductPrintAttributes', () => {
  beforeEach(() => {
    h.row = null;
    h.upsert.mockReset();
    h.toastError.mockReset();
  });

  it('sem linha no banco, usa o padrão (parede a confirmar, marcas desligadas)', async () => {
    const { result } = renderHook(() => useProductPrintAttributes('p1'), { wrapper });
    await waitFor(() => expect(result.current.attributes).toBeDefined());
    expect(result.current.attributes).toMatchObject({
      product_id: 'p1',
      corpo_cilindrico: false,
      preparado_sublimacao: false,
      parede: 'a_confirmar',
    });
  });

  it('salvar uma marca mantém as outras e grava com origem "tela"', async () => {
    h.row = {
      product_id: 'p1',
      corpo_cilindrico: false,
      preparado_sublimacao: true,
      parede: 'dupla',
      origem: 'texto',
      updated_at: null,
    };
    const { result } = renderHook(() => useProductPrintAttributes('p1'), { wrapper });
    await waitFor(() => expect(result.current.attributes?.parede).toBe('dupla'));
    act(() => result.current.save({ corpo_cilindrico: true }));
    await waitFor(() => expect(h.upsert).toHaveBeenCalledTimes(1));
    expect(h.upsert).toHaveBeenCalledWith(
      {
        product_id: 'p1',
        corpo_cilindrico: true,
        preparado_sublimacao: true,
        parede: 'dupla',
        origem: 'tela',
      },
      { onConflict: 'product_id' },
    );
  });

  it('sem produto salvo, não consulta e avisa ao tentar gravar', async () => {
    const { result } = renderHook(() => useProductPrintAttributes(undefined), { wrapper });
    act(() => result.current.save({ parede: 'simples' }));
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(h.upsert).not.toHaveBeenCalled();
  });
});
