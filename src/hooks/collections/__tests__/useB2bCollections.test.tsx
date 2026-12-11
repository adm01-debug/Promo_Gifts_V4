import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  B2bWriteDeniedError,
  DYNAMIC_B2B_COLLECTION_IDS,
  isDynamicB2bCollection,
  mapB2bCollection,
  pickUniqueSlug,
  slugifyCollectionName,
  useB2bCollectionMutations,
  useB2bCollectionProducts,
  useB2bCollections,
} from '../useB2bCollections';

const h = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  let result: { data: unknown; error: unknown; count?: number } = { data: [], error: null };
  const makeBuilder = (table: string) => {
    const b: Record<string, unknown> = {};
    const chain = (method: string) =>
      vi.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return b;
      });
    for (const m of [
      'select',
      'insert',
      'update',
      'delete',
      'upsert',
      'eq',
      'like',
      'order',
      'range',
      'limit',
    ]) {
      b[m] = chain(m);
    }
    b.maybeSingle = vi.fn(() => Promise.resolve(result));
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return b;
  };
  return {
    calls,
    setResult: (r: { data: unknown; error: unknown; count?: number }) => {
      result = r;
    },
    from: vi.fn((table: string) => makeBuilder(table)),
  };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: h.from } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('helpers de coleções B2B', () => {
  it('reconhece só as 3 coleções dinâmicas do sync diário', () => {
    expect(DYNAMIC_B2B_COLLECTION_IDS.size).toBe(3);
    expect(isDynamicB2bCollection('a1b2c3d4-0001-0000-0000-000000000001')).toBe(true);
    expect(isDynamicB2bCollection('0c17a442-78f9-4889-bbfd-31e983cd9861')).toBe(false);
  });

  it('mapeia contagem de produtos e nulos', () => {
    const c = mapB2bCollection({
      id: '1',
      name: 'Natal 2026',
      slug: 'natal-2026',
      description: null,
      image_url: null,
      is_public: null,
      is_featured: true,
      display_order: null,
      b2b_collection_products: [{ count: 92 }],
    });
    expect(c).toMatchObject({
      product_count: 92,
      is_public: false,
      is_featured: true,
      display_order: 0,
    });
  });

  it('gera slug sem acento nem símbolo', () => {
    expect(slugifyCollectionName('Eco-Friendly & Sustentável')).toBe('eco-friendly-sustentavel');
    expect(slugifyCollectionName('  Verão 2026 ')).toBe('verao-2026');
    expect(slugifyCollectionName('!!!')).toBe('');
  });
});

describe('useB2bCollections', () => {
  beforeEach(() => {
    h.calls.length = 0;
    vi.clearAllMocks();
  });

  it('não-admin só consulta coleções públicas, ordenadas por destaque e ordem', async () => {
    h.setResult({
      data: [
        {
          id: 'a',
          name: 'Natal',
          slug: 'natal',
          description: null,
          image_url: null,
          is_public: true,
          is_featured: true,
          display_order: 1,
          b2b_collection_products: [{ count: 3 }],
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useB2bCollections(false), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0].product_count).toBe(3);
    expect(h.calls.some((c) => c.method === 'eq' && c.args[0] === 'is_public')).toBe(true);
    expect(h.calls.filter((c) => c.method === 'order').map((c) => c.args[0])).toEqual([
      'is_featured',
      'display_order',
      'name',
    ]);
  });

  it('admin vê também as ocultas (sem filtro is_public)', async () => {
    h.setResult({ data: [], error: null });
    const { result } = renderHook(() => useB2bCollections(true), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.calls.some((c) => c.method === 'eq' && c.args[0] === 'is_public')).toBe(false);
    expect(result.current.data).toEqual([]);
  });

  it('propaga erro do banco', async () => {
    h.setResult({ data: null, error: new Error('boom') });
    const { result } = renderHook(() => useB2bCollections(false), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useB2bCollectionProducts', () => {
  beforeEach(() => {
    h.calls.length = 0;
  });

  it('pagina, filtra produtos ativos e mapeia o card', async () => {
    h.setResult({
      data: [
        {
          id: 'l1',
          product_id: 'p1',
          display_order: 2,
          products: { id: 'p1', name: 'Caneca', sku: 'CN-1', primary_image_url: 'x.jpg' },
        },
      ],
      error: null,
      count: 100,
    });
    const { result } = renderHook(() => useB2bCollectionProducts('col', 1), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({
      total: 100,
      items: [
        {
          linkId: 'l1',
          productId: 'p1',
          displayOrder: 2,
          name: 'Caneca',
          sku: 'CN-1',
          imageUrl: 'x.jpg',
        },
      ],
    });
    expect(h.calls.find((c) => c.method === 'range')?.args).toEqual([48, 95]);
    expect(h.calls.some((c) => c.method === 'eq' && c.args[0] === 'products.is_active')).toBe(true);
  });

  it('não consulta sem id de coleção', () => {
    const { result } = renderHook(() => useB2bCollectionProducts(undefined, 0), {
      wrapper: wrapper(),
    });
    expect(result.current.fetchStatus).toBe('idle');
  });
});

describe('useB2bCollectionMutations', () => {
  beforeEach(() => {
    h.calls.length = 0;
    h.from.mockClear();
  });

  it('bloqueia edição de produtos e exclusão nas coleções dinâmicas, sem tocar o banco', async () => {
    const { result } = renderHook(() => useB2bCollectionMutations('org'), { wrapper: wrapper() });
    const dyn = 'be449327-bb3c-4382-a564-f6151e63c410';
    await expect(
      result.current.addProduct.mutateAsync({ collectionId: dyn, productId: 'p' }),
    ).rejects.toThrow(/dinâmica/);
    await expect(
      result.current.removeProduct.mutateAsync({ collectionId: dyn, linkId: 'l' }),
    ).rejects.toThrow(/dinâmica/);
    await expect(result.current.deleteCollection.mutateAsync(dyn)).rejects.toThrow(/dinâmica/);
    expect(h.from).not.toHaveBeenCalled();
  });

  it('UPDATE negado pela RLS (0 linhas) vira erro explícito', async () => {
    h.setResult({ data: [], error: null });
    const { result } = renderHook(() => useB2bCollectionMutations('org'), { wrapper: wrapper() });
    await expect(
      result.current.updateCollection.mutateAsync({ id: 'x', input: { is_featured: true } }),
    ).rejects.toBeInstanceOf(B2bWriteDeniedError);
  });

  it('cria coleção com slug e organização', async () => {
    h.setResult({ data: [{ id: 'new' }], error: null });
    const { result } = renderHook(() => useB2bCollectionMutations('org-1'), {
      wrapper: wrapper(),
    });
    await result.current.createCollection.mutateAsync({
      name: 'Dia dos Pais',
      is_public: true,
      is_featured: false,
    });
    const insert = h.calls.find((c) => c.method === 'insert');
    expect(insert?.args[0]).toMatchObject({
      name: 'Dia dos Pais',
      slug: 'dia-dos-pais',
      organization_id: 'org-1',
    });
  });

  it('slug repetido ganha sufixo numérico', async () => {
    h.setResult({ data: [{ slug: 'natal' }, { slug: 'natal-2' }], error: null });
    const { result } = renderHook(() => useB2bCollectionMutations('org-1'), {
      wrapper: wrapper(),
    });
    await result.current.createCollection.mutateAsync({
      name: 'Natal',
      is_public: true,
      is_featured: false,
    });
    const insert = h.calls.find((c) => c.method === 'insert');
    expect(insert?.args[0]).toMatchObject({ slug: 'natal-3' });
    expect(pickUniqueSlug('eco', [])).toBe('eco');
  });

  it('sem organização não cria', async () => {
    const { result } = renderHook(() => useB2bCollectionMutations(null), { wrapper: wrapper() });
    await expect(
      result.current.createCollection.mutateAsync({
        name: 'X',
        is_public: true,
        is_featured: false,
      }),
    ).rejects.toThrow(/Organização/);
  });
});
