import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { dbInvoke } = vi.hoisted(() => ({ dbInvoke: vi.fn() }));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));
vi.mock('@/hooks/common', () => ({ useDebounce: (value: unknown) => value }));

import { useMagazineCatalog, type MagazineCatalogFilters } from '../useMagazineCatalog';

interface Invocation {
  select: string;
  filters: Record<string, unknown>;
  orderBy: { column: string; ascending: boolean };
  countMode: string;
}

const pageCalls = (): Invocation[] =>
  dbInvoke.mock.calls
    .map(([options]) => options)
    .filter((options: Invocation) => options.select !== 'leaf_category_name');

function renderCatalog(filters: Partial<MagazineCatalogFilters> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return renderHook(
    (excludedIds: ReadonlySet<string>) =>
      useMagazineCatalog({
        search: '',
        category: null,
        onlyPersonalizable: false,
        sort: 'name',
        ...filters,
        excludedIds,
      }),
    { wrapper, initialProps: new Set(['p-old']) },
  );
}

describe('useMagazineCatalog', () => {
  beforeEach(() => {
    dbInvoke.mockReset();
    dbInvoke.mockImplementation((options: Invocation) =>
      Promise.resolve(
        options.select === 'leaf_category_name'
          ? {
              records: [{ leaf_category_name: 'Copos' }, { leaf_category_name: 'Copos' }],
              count: 2,
            }
          : { records: [], count: 120 },
      ),
    );
  });

  it('manda ordenação, filtros e exclusão ao servidor e devolve o total real', async () => {
    const { result } = renderCatalog({ sort: 'price-desc', category: 'Copos' });
    await waitFor(() => expect(result.current.total).toBe(120));

    expect(pageCalls()[0]).toMatchObject({
      countMode: 'exact',
      orderBy: { column: 'sale_price', ascending: false },
      filters: {
        is_active: true,
        leaf_category_name: 'Copos',
        id: { op: 'not_in', value: ['p-old'] },
      },
    });
    await waitFor(() => expect(result.current.categoryOptions).toEqual([['Copos', 2]]));
    expect(result.current.searchTotal).toBe(2);
  });

  it('não refaz a consulta quando um produto é adicionado à revista', async () => {
    const { result, rerender } = renderCatalog();
    await waitFor(() => expect(result.current.total).toBe(120));
    const before = pageCalls().length;

    rerender(new Set(['p-old', 'p-new']));

    expect(pageCalls()).toHaveLength(before);
  });
});
