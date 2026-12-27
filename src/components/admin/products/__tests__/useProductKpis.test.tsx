import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProductKpis } from '../useProductKpis';

const dbInvoke = vi.hoisted(() =>
  vi.fn<(opcoes: { filters: Record<string, unknown> }) => Promise<{ count: number }>>(),
);
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }));

const pagina = [
  { is_active: true, price: 10, stock: 0 },
  { is_active: true, price: 30, stock: 5 },
];
const semFiltro = {};
const comPreco = { price_min: 5 };

beforeEach(() => {
  dbInvoke.mockReset();
  dbInvoke.mockImplementation(async ({ filters }) => ({
    count: filters.stock_quantity ? 1704 : 8147,
  }));
});

describe('useProductKpis', () => {
  it('conta ativos e sem estoque no catálogo inteiro, com a busca da lista', async () => {
    const { result } = renderHook(() => useProductKpis(pagina, 'caneta', semFiltro));

    await waitFor(() => expect(result.current.isPageLevel).toBe(false));
    expect(result.current.active).toBe(8147);
    expect(result.current.noStock).toBe(1704);
    expect(result.current.avgPrice).toBe(20);
    expect(dbInvoke.mock.calls[0]?.[0].filters).toMatchObject({
      _search: 'caneta',
      is_active: true,
    });
  });

  it('com faixa de preço, mostra os números da página e não consulta', () => {
    const { result } = renderHook(() => useProductKpis(pagina, '', comPreco));

    expect(result.current).toMatchObject({ active: 2, noStock: 1, isPageLevel: true });
    expect(dbInvoke).not.toHaveBeenCalled();
  });

  it('falha na contagem mantém os números da página', async () => {
    dbInvoke.mockRejectedValue(new Error('falhou'));
    const { result } = renderHook(() => useProductKpis(pagina, '', semFiltro));

    await waitFor(() => expect(dbInvoke).toHaveBeenCalled());
    expect(result.current).toMatchObject({ active: 2, noStock: 1, isPageLevel: true });
  });
});
