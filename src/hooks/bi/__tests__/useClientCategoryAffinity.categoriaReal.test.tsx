import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useClientCategoryAffinity } from '../useClientCategoryAffinity';

const rpc = vi.hoisted(() => vi.fn());
const categorias = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc, from: () => ({ select: () => ({ in: categorias }) }) },
}));

const linha = (product_id: string, product_name: string, total_revenue: number) => ({
  product_id,
  product_name,
  product_image_url: null,
  total_quantity: 1,
  occurrences: 1,
  total_revenue,
  avg_unit_price: total_revenue,
  last_quoted_at: null,
});

const render = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useClientCategoryAffinity('cliente-1'), {
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children),
  });
};

describe('afinidade pela categoria cadastrada no produto', () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({
      data: [linha('p1', 'Modelo Aurora', 900), linha('p2', 'Modelo Boreal', 100)],
      error: null,
    });
  });

  it('usa a categoria real quando o nome do produto não diz nada', async () => {
    categorias.mockResolvedValue({
      data: [
        { id: 'p1', category_name: 'Canecas' },
        { id: 'p2', category_name: 'Garrafas' },
      ],
    });
    const { result } = render();

    await waitFor(() => expect(result.current.favorite?.label).toBe('Canecas'));
    expect(result.current.categories.map((c) => c.slug)).toEqual(['outros', 'garrafas']);
  });

  it('várias categorias sem grupo próprio aparecem como "Outros"', async () => {
    categorias.mockResolvedValue({
      data: [
        { id: 'p1', category_name: 'Canecas' },
        { id: 'p2', category_name: 'Ferramentas' },
      ],
    });
    const { result } = render();

    await waitFor(() => expect(result.current.favorite?.label).toBe('Outros'));
  });
});
