import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  selects: [] as string[],
  filtros: [] as string[],
  resposta: { data: [] as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: (cols: string) => {
        mocks.selects.push(`${tabela}|${cols}`);
        const api: Record<string, unknown> = {
          then: (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) =>
            Promise.resolve(mocks.resposta).then(ok, err),
        };
        for (const nome of ['eq', 'order']) {
          api[nome] = (a: unknown, b?: unknown) => {
            mocks.filtros.push(
              `${nome}(${String(a)}${b === undefined ? '' : `,${JSON.stringify(b)}`})`,
            );
            return api;
          };
        }
        api.overrideTypes = () => api;
        return api;
      },
    }),
  },
}));

const { useProductIncludedPackagings, mapIncludedPackagings } =
  await import('@/hooks/products/useProductIncludedPackagings');

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const AREA_BASE = {
  position: null,
  shape: null,
  width_mm: null,
  height_mm: null,
  diameter_mm: null,
  max_colors: null,
};

const LINHA = {
  id: 'p1',
  name: 'Caixa kraft',
  description: null,
  material: 'Papelão',
  color: 'Kraft',
  finish: null,
  has_inner_cradle: false,
  cradle_material: null,
  internal_height_cm: 5,
  internal_width_cm: 10,
  internal_length_cm: 20,
  internal_diameter_cm: null,
  can_be_customized: true,
  supplier_packaging_name: null,
  is_default: true,
  included_packaging_print_areas: [
    { ...AREA_BASE, id: 'a2', area_name: 'Fundo', diameter_mm: 30, display_order: 2, active: true },
    {
      ...AREA_BASE,
      id: 'a1',
      area_name: 'Tampa',
      width_mm: 50,
      height_mm: 20,
      display_order: 1,
      active: true,
    },
    { ...AREA_BASE, id: 'a3', area_name: 'Inativa', display_order: 3, active: false },
  ],
  included_packaging_techniques: [
    {
      id: 't1',
      technique_name: 'Hot stamping',
      is_recommended: true,
      min_quantity: 100,
      max_colors: 1,
      display_order: 1,
      active: true,
    },
  ],
};

beforeEach(() => {
  mocks.selects.length = 0;
  mocks.filtros.length = 0;
  mocks.resposta = { data: [], error: null };
});

describe('mapIncludedPackagings', () => {
  it('ordena áreas por display_order e descarta inativas', () => {
    const [p] = mapIncludedPackagings([LINHA] as never);
    expect(p.print_areas.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(p.techniques).toHaveLength(1);
    expect(p).not.toHaveProperty('included_packaging_print_areas');
  });
});

describe('useProductIncludedPackagings', () => {
  it('não busca sem productId', () => {
    const { result } = renderHook(() => useProductIncludedPackagings(undefined), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(mocks.selects).toHaveLength(0);
  });

  it('filtra por produto e ativas, ordena por padrão e NÃO pede custo ao vendedor', async () => {
    mocks.resposta = { data: [LINHA], error: null };
    const { result } = renderHook(() => useProductIncludedPackagings('prod-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.filtros).toContain('eq(product_id,"prod-1")');
    expect(mocks.filtros).toContain('eq(active,true)');
    expect(mocks.filtros).toContain('order(is_default,{"ascending":false,"nullsFirst":false})');
    expect(mocks.selects[0]).toContain('product_included_packagings|');
    expect(mocks.selects[0]).not.toContain('setup_cost');
    expect(mocks.selects[0]).not.toContain('unit_cost');
    expect(result.current.data?.[0].print_areas).toHaveLength(2);
  });

  it('pede setup_cost e unit_cost só com includeCosts', async () => {
    mocks.resposta = { data: [LINHA], error: null };
    const { result } = renderHook(
      () => useProductIncludedPackagings('prod-1', { includeCosts: true }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.selects[0]).toContain('setup_cost');
    expect(mocks.selects[0]).toContain('unit_cost');
  });

  it('propaga erro do banco', async () => {
    mocks.resposta = { data: null, error: new Error('falhou') };
    const { result } = renderHook(() => useProductIncludedPackagings('prod-1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
