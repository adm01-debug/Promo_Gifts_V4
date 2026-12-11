import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { groupComposition } from '../useProductComposition';
import { parseMinQuantity, useCategoryMinQuantity } from '../useCategoryMinQuantity';
import { useProductAccessories } from '../useProductAccessories';
import { ProductCatalogInfoBlock } from '@/components/products/ProductCatalogInfoBlock';

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.maybeSingle = m.maybeSingle;
  return { supabase: { rpc: m.rpc, from: () => builder } };
});

function qcWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('groupComposition', () => {
  it('agrupa por parte e mantém percentuais quando fecham 100', () => {
    const parts = groupComposition([
      { material_name: 'Aço inox', group_name: 'Metal', part: 'Corpo', percentage: 100 },
      { material_name: 'Algodão', group_name: 'Têxtil', part: 'Tecido', percentage: 60 },
      { material_name: 'Poliéster', group_name: 'Têxtil', part: 'Tecido', percentage: 40 },
    ]);
    expect(parts).toEqual([
      { part: 'Corpo', items: [{ material: 'Aço inox', percentage: 100 }] },
      {
        part: 'Tecido',
        items: [
          { material: 'Algodão', percentage: 60 },
          { material: 'Poliéster', percentage: 40 },
        ],
      },
    ]);
  });

  it('omite percentuais da parte cuja soma não fecha 100', () => {
    const [p] = groupComposition([
      { material_name: 'Algodão', group_name: 'Têxtil', part: 'Tecido', percentage: 60 },
      { material_name: 'Poliéster', group_name: 'Têxtil', part: 'Tecido', percentage: 30 },
    ]);
    expect(p.items.map((i) => i.percentage)).toEqual([null, null]);
  });

  it('parte vazia vira "Produto"; lista vazia vira []', () => {
    expect(
      groupComposition([
        { material_name: 'PP', group_name: 'Plástico', part: '', percentage: 100 },
      ])[0].part,
    ).toBe('Produto');
    expect(groupComposition([])).toEqual([]);
  });
});

describe('parseMinQuantity', () => {
  it('aceita inteiros positivos e rejeita o resto', () => {
    expect(parseMinQuantity('50')).toBe(50);
    expect(parseMinQuantity(' 25 ')).toBe(25);
    expect(parseMinQuantity('0')).toBeNull();
    expect(parseMinQuantity('abc')).toBeNull();
    expect(parseMinQuantity(null)).toBeNull();
  });
});

describe('hooks de catálogo do produto', () => {
  beforeEach(() => vi.clearAllMocks());

  it('useCategoryMinQuantity lê min_quantity; sem categoria não consulta', async () => {
    m.maybeSingle.mockResolvedValue({ data: { attribute_value: '50' }, error: null });
    const { result } = renderHook(() => useCategoryMinQuantity('cat'), { wrapper: qcWrapper() });
    await waitFor(() => expect(result.current.data).toBe(50));
    const idle = renderHook(() => useCategoryMinQuantity(null), { wrapper: qcWrapper() });
    expect(idle.result.current.fetchStatus).toBe('idle');
  });

  it('useProductAccessories chama a RPC com o produto', async () => {
    m.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useProductAccessories('p1'), { wrapper: qcWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(m.rpc).toHaveBeenCalledWith('fn_get_product_accessories', { p_product_id: 'p1' });
  });
});

describe('ProductCatalogInfoBlock', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mostra aviso de mínimo, acessório obrigatório e composição', async () => {
    m.maybeSingle.mockResolvedValue({ data: { attribute_value: '50' }, error: null });
    m.rpc.mockImplementation((fn: string) =>
      Promise.resolve({
        error: null,
        data:
          fn === 'fn_get_product_accessories'
            ? [
                {
                  accessory_category_id: 'ac1',
                  accessory_category_name: 'Embalagem | Canetas',
                  display_label: 'Estojo',
                  is_required: true,
                  relationship_type: 'packaging',
                },
              ]
            : [{ material_name: 'Aço inox', group_name: 'Metal', part: 'Corpo', percentage: 100 }],
      }),
    );
    render(<ProductCatalogInfoBlock productId="p1" categoryId="c1" categoryName="Canetas" />, {
      wrapper: qcWrapper(),
    });
    expect(await screen.findByTestId('product-category-min-quantity')).toHaveTextContent('50 un.');
    expect(screen.getByText('Obrigatório')).toBeInTheDocument();
    expect(screen.getByText('Estojo')).toBeInTheDocument();
    expect(screen.getByTestId('product-composition')).toHaveTextContent('Aço inox (100%)');
  });

  it('sem nenhum dado não renderiza o bloco', async () => {
    m.maybeSingle.mockResolvedValue({ data: null, error: null });
    m.rpc.mockResolvedValue({ data: [], error: null });
    render(<ProductCatalogInfoBlock productId="p1" categoryId="c1" />, { wrapper: qcWrapper() });
    await waitFor(() => expect(screen.queryByTestId('product-catalog-info-loading')).toBeNull());
    expect(screen.queryByTestId('product-catalog-info')).toBeNull();
  });
});
