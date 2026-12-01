import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dbInvoke } from '@/lib/db/postgrest';
import type { ExternalProductForKit } from '@/lib/kit-builder';

vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

const makeProducts = (start: number, count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `product-${start + index}` }));

describe('fetchAllActiveProducts', () => {
  it('pagina além de 200 resultados com ordenação determinística', async () => {
    const mockedDbInvoke = vi.mocked(dbInvoke);
    mockedDbInvoke
      .mockResolvedValueOnce({ count: 450, records: makeProducts(0, 200) })
      .mockResolvedValueOnce({ count: 200, records: makeProducts(200, 200) })
      .mockResolvedValueOnce({ count: 50, records: makeProducts(400, 50) });

    const { fetchAllActiveProducts } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const records = await fetchAllActiveProducts('id, name', 'garrafa', {
      product_type: 'packaging',
    });

    expect(records).toHaveLength(450);
    expect(mockedDbInvoke).toHaveBeenCalledTimes(3);
    expect(mockedDbInvoke).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        countMode: 'exact',
        filters: { _search: 'garrafa', active: true, product_type: 'packaging' },
        limit: 200,
        offset: 0,
        secondaryOrderBy: { ascending: true, column: 'id' },
      }),
    );
    expect(mockedDbInvoke).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ countMode: 'none', offset: 400 }),
    );
  });

  it('busca as páginas restantes em paralelo e mantém a ordem do catálogo', async () => {
    const mockedDbInvoke = vi.mocked(dbInvoke);
    let inFlight = 0;
    let maxInFlight = 0;
    mockedDbInvoke.mockImplementation((async (args: { offset: number }) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      // Páginas mais adiante respondem antes: a ordem final não pode depender disso.
      await new Promise((resolve) => setTimeout(resolve, 20 - args.offset / 100));
      inFlight -= 1;
      const size = Math.min(200, 1250 - args.offset);
      return { count: args.offset === 0 ? 1250 : null, records: makeProducts(args.offset, size) };
    }) as never);

    const { fetchAllActiveProducts } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const records = await fetchAllActiveProducts('id', '');

    expect(records).toHaveLength(1250);
    expect(records.map((r) => r.id)).toEqual(makeProducts(0, 1250).map((r) => r.id));
    expect(mockedDbInvoke).toHaveBeenCalledTimes(7);
    expect(maxInFlight).toBeGreaterThan(1);
    mockedDbInvoke.mockReset();
  });

  it('sem count exato, segue em série até a página curta', async () => {
    const mockedDbInvoke = vi.mocked(dbInvoke);
    mockedDbInvoke
      .mockResolvedValueOnce({ count: null, records: makeProducts(0, 200) })
      .mockResolvedValueOnce({ count: null, records: makeProducts(200, 30) });

    const { fetchAllActiveProducts } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const records = await fetchAllActiveProducts('id', '');

    expect(records).toHaveLength(230);
    expect(mockedDbInvoke).toHaveBeenCalledTimes(2);
    expect(mockedDbInvoke).toHaveBeenNthCalledWith(2, expect.objectContaining({ offset: 200 }));
  });
});

describe('Kit Maker public catalog contracts', () => {
  it('uses only public Gold columns for products and packaging', async () => {
    const { KIT_ITEM_SELECT, KIT_PACKAGING_SELECT } =
      await import('@/hooks/kit-builder/useKitBuilderQueries');

    for (const projection of [KIT_ITEM_SELECT, KIT_PACKAGING_SELECT]) {
      expect(projection).toContain('sale_price');
      expect(projection).not.toContain('base_price');
      expect(projection).not.toContain('is_box');
      expect(projection).not.toContain('is_replaceable');
      expect(projection).not.toContain('allowed_variant_ids');
    }
    expect(KIT_PACKAGING_SELECT).toContain('packaging_finish');
  });

  it('separates canonical packaging rows from selectable kit products', async () => {
    const { isCanonicalPackagingProduct, isKitSelectableProduct } =
      await import('@/hooks/kit-builder/useKitBuilderQueries');
    const product = {
      id: 'p-1',
      name: 'Garrafa',
      sku: 'GAR-01',
      sale_price: 49.9,
      image_url: null,
      primary_image_url: null,
      product_type: 'product',
    } satisfies ExternalProductForKit;
    const packaging = { ...product, id: 'pkg-1', product_type: 'packaging' };

    expect(isKitSelectableProduct(product)).toBe(true);
    expect(isCanonicalPackagingProduct(product)).toBe(false);
    expect(isCanonicalPackagingProduct(packaging)).toBe(true);
    expect(isKitSelectableProduct(packaging)).toBe(false);
  });

  it('does not discard a valid product merely because its shipping metadata mentions caixa', async () => {
    const { isKitSelectableProduct } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const product = {
      id: 'p-shipping-box',
      name: 'Garrafa com embalagem',
      sku: 'GAR-BOX',
      sale_price: 49.9,
      primary_image_url: null,
      packing_type: 'caixa de transporte',
      product_type: 'product',
    } satisfies ExternalProductForKit;

    expect(isKitSelectableProduct(product)).toBe(true);
  });

  it('mantém catálogos completos para a IA enquanto filtra apenas os seletores', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'product_variants') {
        return { count: 0, records: [] } as never;
      }
      if ((request.filters as Record<string, unknown>).product_type === 'packaging') {
        return {
          count: 1,
          records: [
            {
              id: 'box-1',
              name: 'Caixa Premium',
              sku: 'CX-1',
              sale_price: 20,
              primary_image_url: null,
              product_type: 'packaging',
              internal_width_cm: 30,
              internal_height_cm: 20,
              internal_length_cm: 10,
            },
          ],
        } as never;
      }
      return {
        count: 2,
        records: [
          {
            id: 'p-1', name: 'Garrafa', sku: 'GAR', sale_price: 30,
            primary_image_url: null, product_type: 'product', width_cm: 5,
            height_cm: 20, length_cm: 5,
          },
          {
            id: 'p-2', name: 'Caderno', sku: 'CAD', sale_price: 25,
            primary_image_url: null, product_type: 'product', width_cm: 15,
            height_cm: 20, length_cm: 2,
          },
        ],
      } as never;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const { useKitBuilderQueries } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });

    await waitFor(() => expect(result.current.completeItemCatalog).toHaveLength(2));
    const callsBeforeFilter = vi.mocked(dbInvoke).mock.calls.length;
    act(() => result.current.setItemFilters({ search: 'Garrafa' }));
    await waitFor(() => expect(result.current.availableItems).toHaveLength(1), { timeout: 1_000 });

    expect(result.current.completeItemCatalog).toHaveLength(2);
    expect(vi.mocked(dbInvoke)).toHaveBeenCalledTimes(callsBeforeFilter);
  });

  it('projeta estoque agregado no catálogo de itens sem uma requisição por card (etapa 13)', async () => {
    let productVariantsCalls = 0;
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'product_variants') {
        productVariantsCalls += 1;
        return {
          count: 3,
          records: [
            // p-with-stock: duas variantes ativas, estoque conhecido (soma = 12).
            { id: 'v1', product_id: 'p-with-stock', stock_quantity: 5, color_name: null },
            { id: 'v2', product_id: 'p-with-stock', stock_quantity: 7, color_name: null },
            // p-zero-stock: variante ativa encontrada, mas sem estoque — 0 é
            // um dado conhecido, não pode virar "desconhecido".
            { id: 'v3', product_id: 'p-zero-stock', stock_quantity: 0, color_name: null },
          ],
        } as never;
      }
      if ((request.filters as Record<string, unknown>).product_type === 'packaging') {
        return { count: 0, records: [] } as never;
      }
      return {
        count: 3,
        records: [
          {
            id: 'p-with-stock', name: 'Com estoque', sku: 'ST-1', sale_price: 10,
            primary_image_url: null, product_type: 'product', width_cm: 5, height_cm: 5, length_cm: 5,
          },
          {
            id: 'p-zero-stock', name: 'Sem estoque', sku: 'ST-0', sale_price: 10,
            primary_image_url: null, product_type: 'product', width_cm: 5, height_cm: 5, length_cm: 5,
          },
          {
            // p-unknown-stock: não aparece em nenhuma variante retornada —
            // estoque desconhecido, nunca lido como zero.
            id: 'p-unknown-stock', name: 'Estoque desconhecido', sku: 'ST-U', sale_price: 10,
            primary_image_url: null, product_type: 'product', width_cm: 5, height_cm: 5, length_cm: 5,
          },
        ],
      } as never;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const { useKitBuilderQueries } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });

    await waitFor(() => {
      const byId = new Map(result.current.completeItemCatalog.map((i) => [i.id, i.stock]));
      expect(byId.get('p-with-stock')).toBe(12);
    });

    const byId = new Map(result.current.completeItemCatalog.map((i) => [i.id, i.stock]));
    // null (desconhecido) e 0 (sem estoque) nunca podem ser confundidos.
    expect(byId.get('p-zero-stock')).toBe(0);
    expect(byId.get('p-unknown-stock')).toBeNull();

    // Uma única leitura paginada de product_variants para o catálogo
    // inteiro — nunca uma requisição por card.
    expect(productVariantsCalls).toBe(1);
  });

  it('vira "desconhecido" (nunca fica preso em carregando) quando a query de estoque esgota as retries', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'product_variants') {
        throw new Error('falha simulada de rede');
      }
      if ((request.filters as Record<string, unknown>).product_type === 'packaging') {
        return { count: 0, records: [] } as never;
      }
      return {
        count: 1,
        records: [
          {
            id: 'p-1', name: 'Garrafa', sku: 'GAR', sale_price: 30,
            primary_image_url: null, product_type: 'product', width_cm: 5, height_cm: 20, length_cm: 5,
          },
        ],
      } as never;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const { useKitBuilderQueries } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });

    await waitFor(() => {
      expect(result.current.completeItemCatalog[0]?.stock).toBeNull();
    });
  });

  it('busca de caixa encontra por nome, SKU ou material (etapa 16)', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'product_variants') {
        return { count: 0, records: [] } as never;
      }
      if ((request.filters as Record<string, unknown>).product_type === 'packaging') {
        return {
          count: 2,
          records: [
            {
              id: 'box-1',
              name: 'Caixa Premium',
              sku: 'CX-001',
              sale_price: 20,
              primary_image_url: null,
              product_type: 'packaging',
              internal_width_cm: 30,
              internal_height_cm: 20,
              internal_length_cm: 10,
              materials: ['Papelão Kraft'],
            },
            {
              id: 'box-2',
              name: 'Estojo Executivo',
              sku: 'EST-777',
              sale_price: 35,
              primary_image_url: null,
              product_type: 'packaging',
              internal_width_cm: 25,
              internal_height_cm: 15,
              internal_length_cm: 8,
              materials: ['MDF'],
            },
            {
              // Produto com múltiplos materiais: resolveProductMaterial() só
              // expõe o primeiro (materials[0]) para exibição/faceta, mas a
              // busca precisa alcançar todos — não só o primeiro.
              id: 'box-3',
              name: 'Caixa Dupla Face',
              sku: 'CX-DF-9',
              sale_price: 40,
              primary_image_url: null,
              product_type: 'packaging',
              internal_width_cm: 20,
              internal_height_cm: 12,
              internal_length_cm: 6,
              materials: ['Papel', 'Couro'],
            },
          ],
        } as never;
      }
      return { count: 0, records: [] } as never;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
    const { useKitBuilderQueries } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });

    await waitFor(() => expect(result.current.completeBoxCatalog).toHaveLength(3));

    // Por SKU (já suportado antes da etapa 16 — não deve regredir).
    act(() => result.current.setBoxFilters({ search: 'CX-001' }));
    await waitFor(() =>
      expect(result.current.availableBoxes.map((b) => b.id)).toEqual(['box-1']),
    );

    // Por material (gap fechado pela etapa 16). Cada waitFor abaixo checa o
    // resultado final diretamente (não só o length) para não passar com o
    // estado do filtro anterior ainda não recomputado pelo debounce.
    act(() => result.current.setBoxFilters({ search: 'mdf' }));
    await waitFor(() =>
      expect(result.current.availableBoxes.map((b) => b.id)).toEqual(['box-2']),
    );

    // Segundo material de um produto com múltiplos materiais também precisa
    // ser encontrado, não só materials[0].
    act(() => result.current.setBoxFilters({ search: 'couro' }));
    await waitFor(() =>
      expect(result.current.availableBoxes.map((b) => b.id)).toEqual(['box-3']),
    );

    // Termo que não bate com nome, SKU nem material.
    act(() => result.current.setBoxFilters({ search: 'inexistente' }));
    await waitFor(() => expect(result.current.availableBoxes).toEqual([]));
  });
});

describe('useKitComponentPrintAreas', () => {
  const wrapper = ({ children }: { children: ReactNode }) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return createElement(QueryClientProvider, { client }, children);
  };

  it('retorna as áreas reais quando o produto tem print_area_techniques cadastradas', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'print_area_techniques') {
        return {
          count: 2,
          records: [
            { location_code: 'frente', location_name: 'Frente', technique_order: 1 },
            { location_code: 'costas', location_name: 'Costas', technique_order: 2 },
          ],
        } as never;
      }
      throw new Error(`tabela inesperada: ${request.table}`);
    });

    const { useKitComponentPrintAreas } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitComponentPrintAreas('product-1'), { wrapper });

    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(result.current.data).toEqual([
      { code: 'frente', name: 'Frente' },
      { code: 'costas', name: 'Costas' },
    ]);
  });

  it('retorna array vazio quando o produto não tem nenhuma área cadastrada', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'print_area_techniques') {
        return { count: 0, records: [] } as never;
      }
      throw new Error(`tabela inesperada: ${request.table}`);
    });

    const { useKitComponentPrintAreas } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitComponentPrintAreas('product-2'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it('não confunde duas técnicas na mesma área — dedup por location_code', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'print_area_techniques') {
        return {
          count: 3,
          records: [
            { location_code: 'frente', location_name: 'Frente', technique_order: 1 },
            { location_code: 'frente', location_name: 'Frente', technique_order: 2 },
            { location_code: 'costas', location_name: 'Costas', technique_order: 3 },
          ],
        } as never;
      }
      throw new Error(`tabela inesperada: ${request.table}`);
    });

    const { useKitComponentPrintAreas } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitComponentPrintAreas('product-3'), { wrapper });

    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(result.current.data).toEqual([
      { code: 'frente', name: 'Frente' },
      { code: 'costas', name: 'Costas' },
    ]);
  });

  it('descarta linhas sem location_code ou location_name', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'print_area_techniques') {
        return {
          count: 3,
          records: [
            { location_code: null, location_name: 'Sem código', technique_order: 1 },
            { location_code: 'lateral', location_name: null, technique_order: 2 },
            { location_code: 'frente', location_name: 'Frente', technique_order: 3 },
          ],
        } as never;
      }
      throw new Error(`tabela inesperada: ${request.table}`);
    });

    const { useKitComponentPrintAreas } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitComponentPrintAreas('product-4'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ code: 'frente', name: 'Frente' }]);
  });

  it('vira erro (nunca fica preso em carregando) quando a query esgota as retries', async () => {
    vi.mocked(dbInvoke).mockImplementation(async (request) => {
      if (request.table === 'print_area_techniques') {
        throw new Error('falha simulada de rede');
      }
      throw new Error(`tabela inesperada: ${request.table}`);
    });

    const { useKitComponentPrintAreas } = await import('@/hooks/kit-builder/useKitBuilderQueries');
    const { result } = renderHook(() => useKitComponentPrintAreas('product-5'), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
