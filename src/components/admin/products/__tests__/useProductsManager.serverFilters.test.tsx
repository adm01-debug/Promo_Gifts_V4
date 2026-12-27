/**
 * Cadastros > Produtos: filtros de pre\u00e7o e de kit precisam ir na consulta ao cat\u00e1logo,
 * sen\u00e3o resultado e contagem valem s\u00f3 para a p\u00e1gina carregada.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchPromobrindProducts: vi.fn(),
  mutateAsync: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/hooks/products/useDiscontinuedProducts', () => ({
  useRequestDeactivation: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));
vi.mock('@/lib/db/postgrest', () => ({ dbInvokeSingle: vi.fn(), dbInvokeDelete: vi.fn() }));
vi.mock('@/hooks/admin', () => ({ useAuditLog: () => ({ logAction: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/lib/external-db', () => ({
  fetchPromobrindProducts: mocks.fetchPromobrindProducts,
  getProductImageUrl: () => null,
  getProductPrice: () => 0,
  getProductStock: () => 0,
}));

import { useProductsManager } from '../useProductsManager';

async function applyFilters(
  filters: Parameters<ReturnType<typeof useProductsManager>['handleFiltersChange']>[0],
) {
  const hook = renderHook(() => useProductsManager());
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  await act(async () => {
    hook.result.current.handleFiltersChange(filters);
    await Promise.resolve();
  });
  // o fetch real acontece ap\u00f3s o import din\u00e2mico do m\u00f3dulo external-db
  await waitFor(() => expect(mocks.fetchPromobrindProducts.mock.calls.length).toBeGreaterThan(1));
  return hook;
}

function lastCallFilters() {
  const calls = mocks.fetchPromobrindProducts.mock.calls;
  return (calls[calls.length - 1]?.[0] ?? {}) as { filters?: Record<string, unknown> };
}

describe('useProductsManager \u2014 filtros de pre\u00e7o e kit no servidor', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    mocks.fetchPromobrindProducts.mockResolvedValue({ products: [], count: 978 });
  });

  it('envia faixa de pre\u00e7o e is_kit na consulta, com contagem do cat\u00e1logo inteiro', async () => {
    await applyFilters({ price_min: 10, price_max: 50, is_kit: true });

    const { filters } = lastCallFilters();
    expect(filters).toMatchObject({ sale_price: { op: 'between', value: [10, 50] }, is_kit: true });
    expect(mocks.fetchPromobrindProducts).toHaveBeenLastCalledWith(
      expect.objectContaining({ returnCount: true }),
    );
  });

  it('volta \u00e0 mesma busca, filtro e p\u00e1gina depois de recarregar, com uma carga s\u00f3', async () => {
    sessionStorage.setItem(
      'admin-products-list:v1',
      JSON.stringify({
        searchTerm: 'caneta',
        currentPage: 3,
        pageSize: 25,
        advancedFilters: { is_kit: true },
      }),
    );

    const { result } = renderHook(() => useProductsManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(mocks.fetchPromobrindProducts).toHaveBeenCalledTimes(1);
    expect(mocks.fetchPromobrindProducts).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'caneta', limit: 25, offset: 50 }),
    );
    expect(result.current.currentPage).toBe(3);
  });

  it('envia s\u00f3 o teto quando n\u00e3o h\u00e1 piso', async () => {
    await applyFilters({ price_max: 50 });

    expect(lastCallFilters().filters?.sale_price).toEqual({ op: 'between', value: [null, 50] });
  });

  it('n\u00e3o envia filtro de pre\u00e7o quando os campos est\u00e3o vazios', async () => {
    await applyFilters({ price_min: 0, price_max: 0 });

    expect(lastCallFilters().filters?.sale_price).toBeUndefined();
    expect(lastCallFilters().filters?.is_kit).toBeUndefined();
  });
});
