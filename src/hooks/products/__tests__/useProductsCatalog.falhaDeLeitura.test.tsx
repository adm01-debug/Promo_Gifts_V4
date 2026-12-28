import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: vi.fn().mockRejectedValue(new Error('timeout')),
  shouldRetry: () => false,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) } },
}));
vi.mock('@/lib/external-db/products-detail', () => ({
  fetchPromobrindCategories: vi.fn().mockResolvedValue([]),
}));

import { useProductsCatalog } from '../useProductsLightweight';

describe('useProductsCatalog', () => {
  it('falha de leitura é erro, não "nenhum produto encontrado"', async () => {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useProductsCatalog(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
