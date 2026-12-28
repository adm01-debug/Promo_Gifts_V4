/**
 * Cliente real sem histórico nunca recebe número simulado; o cliente demo continua recebendo.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const rpc = vi.fn();
const selectCrm = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));
vi.mock('@/lib/crm-db', () => ({ selectCrm: (...args: unknown[]) => selectCrm(...args) }));

import { DEMO_CLIENT_ID } from '@/lib/bi/demoClient';
import { useClientAffinity } from '../useClientAffinity';
import { useClientCategoryAffinity } from '../useClientCategoryAffinity';
import { useClientSeasonality } from '../useClientSeasonality';
import { useIndustryCategoryTrends } from '../useIndustryCategoryTrends';
import { useIndustryTrends } from '../useIndustryTrends';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: [], error: null });
  selectCrm.mockReset().mockResolvedValue([{ id: 'empresa-1' }]);
});

describe('BI sem histórico', () => {
  it('afinidade do cliente real vem vazia', async () => {
    const { result } = renderHook(() => useClientAffinity('cliente-1'), { wrapper });

    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual({
      isMock: false,
      realProductsCount: 0,
      categories: [],
      topProducts: [],
    });
  });

  it('categorias do cliente real vêm vazias', async () => {
    const { result } = renderHook(() => useClientCategoryAffinity('cliente-1'), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.categories).toEqual([]);
    expect(result.current.isMock).toBe(false);
  });

  it('tendência do ramo sem vendas vem vazia', async () => {
    const { result } = renderHook(
      () => ({
        produtos: useIndustryTrends('Seguros', 'cliente-1'),
        categorias: useIndustryCategoryTrends('Seguros', 'cliente-1'),
      }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.produtos.data).toBeDefined());
    await waitFor(() => expect(result.current.categorias.isLoading).toBe(false));
    expect(result.current.produtos.data?.trends).toEqual([]);
    expect(result.current.categorias.categories).toEqual([]);
  });

  it('sazonalidade com menos de 3 meses não inventa pico', async () => {
    const { result } = renderHook(() => useClientSeasonality('cliente-1', null), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isMock).toBe(false);
    expect(result.current.hasEnoughData).toBe(false);
    expect(result.current.client.every((c) => c.quotesCount === 0)).toBe(true);
    expect(result.current.nextPeakMonth).toBeNull();
  });

  it('cliente demo continua com os dados simulados', async () => {
    const { result } = renderHook(
      () => ({
        afinidade: useClientAffinity(DEMO_CLIENT_ID),
        categorias: useClientCategoryAffinity(DEMO_CLIENT_ID),
        setor: useIndustryTrends('Tecnologia', DEMO_CLIENT_ID),
      }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.setor.data).toBeDefined());
    await waitFor(() => expect(result.current.afinidade.data).toBeDefined());
    expect(result.current.afinidade.data?.isMock).toBe(true);
    expect(result.current.categorias.categories.length).toBeGreaterThan(0);
    expect(result.current.setor.data?.trends.length).toBeGreaterThan(0);
    expect(rpc).not.toHaveBeenCalled();
  });
});
