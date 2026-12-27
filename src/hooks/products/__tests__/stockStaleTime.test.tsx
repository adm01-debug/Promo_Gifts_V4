import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const { useQueryMock } = vi.hoisted(() => ({ useQueryMock: vi.fn(() => ({ data: undefined })) }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: useQueryMock,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/stock/stockFetcher', () => ({ fetchAndProcessStockData: vi.fn() }));

import { useExternalVariantStock } from '../useExternalVariantStock';
import { useVariantStock } from '../useVariantStock';

const lastOptions = (): Record<string, unknown> => Object(useQueryMock.mock.calls.at(-1)?.at(0));

describe('validade do estoque na tela', () => {
  it('estoque do produto revalida depois de 2 minutos', () => {
    renderHook(() => useExternalVariantStock('p1'));
    expect(lastOptions().staleTime).toBe(120_000);
  });

  it('painel de estoque revalida ao voltar para a tela', () => {
    renderHook(() => useVariantStock());
    expect(lastOptions().staleTime).toBe(120_000);
    expect(lastOptions().refetchOnMount).toBeUndefined();
  });
});
