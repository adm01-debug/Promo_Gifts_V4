import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const gt = vi.fn();
const select = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (cols: string) => {
        select(cols);
        return { in: () => ({ eq: () => ({ gt }) }) };
      },
    }),
  },
}));

import { pickSaleMultiplier, useVariantSaleMultiplier } from '../useVariantSaleMultiplier';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('pickSaleMultiplier', () => {
  it('só devolve múltiplo quando for maior que 1', () => {
    expect(
      pickSaleMultiplier([{ variant_id: 'a', sale_multiplier: 1, is_preferred: true }], 'a'),
    ).toBeNull();
    expect(
      pickSaleMultiplier([{ variant_id: 'a', sale_multiplier: 0, is_preferred: true }], 'a'),
    ).toBeNull();
    expect(
      pickSaleMultiplier([{ variant_id: 'a', sale_multiplier: null, is_preferred: true }], 'a'),
    ).toBeNull();
    expect(pickSaleMultiplier([], 'a')).toBeNull();
    expect(
      pickSaleMultiplier([{ variant_id: 'a', sale_multiplier: 6, is_preferred: true }], 'a'),
    ).toBe(6);
  });

  it('prioriza a variante selecionada e a fonte preferida', () => {
    const rows = [
      { variant_id: 'a', sale_multiplier: 4, is_preferred: false },
      { variant_id: 'a', sale_multiplier: 6, is_preferred: true },
      { variant_id: 'b', sale_multiplier: 12, is_preferred: true },
    ];
    expect(pickSaleMultiplier(rows, 'a')).toBe(6);
    expect(pickSaleMultiplier(rows, 'b')).toBe(12);
  });

  it('sem seleção usa o maior múltiplo entre as variantes', () => {
    const rows = [
      { variant_id: 'a', sale_multiplier: 4, is_preferred: true },
      { variant_id: 'b', sale_multiplier: 12, is_preferred: true },
    ];
    expect(pickSaleMultiplier(rows, null)).toBe(12);
  });
});

describe('useVariantSaleMultiplier', () => {
  beforeEach(() => {
    gt.mockReset();
    select.mockReset();
  });

  it('lê apenas colunas sem custo e devolve o múltiplo > 1', async () => {
    gt.mockResolvedValue({
      data: [{ variant_id: 'v1', sale_multiplier: 6, is_preferred: true }],
      error: null,
    });
    const { result } = renderHook(() => useVariantSaleMultiplier([{ id: 'v1' }], 'v1'), {
      wrapper,
    });
    await waitFor(() => expect(result.current).toBe(6));
    expect(select).toHaveBeenCalledWith('variant_id,sale_multiplier,is_preferred');
  });

  it('erro de leitura não mostra nada (nem quebra)', async () => {
    gt.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    const { result } = renderHook(() => useVariantSaleMultiplier([{ id: 'v1' }], 'v1'), {
      wrapper,
    });
    await waitFor(() => expect(gt).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });

  it('sem variações não consulta', () => {
    const { result } = renderHook(() => useVariantSaleMultiplier([], null), { wrapper });
    expect(result.current).toBeNull();
    expect(gt).not.toHaveBeenCalled();
  });
});
