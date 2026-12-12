import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { user: { id: 'u1' } as { id: string } | null, rolesLoaded: true },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/hooks/products/usePackagingCoverage', () => ({
  PACKAGING_COVERAGE_KEY: ['packaging-coverage'],
}));

const { parseLinkResult, useLinkPackaging } = await import('@/hooks/products/useLinkPackaging');
const { useProductAccessories } = await import('@/hooks/products/useProductAccessories');
const { parseProductPackagingSummary, useProductPackagingSummary } =
  await import('@/hooks/products/useProductPackagingSummary');
const { parsePackagingFlags, useProductPackagingFlags } =
  await import('@/hooks/products/useProductPackagingFlags');

function criarWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return { wrapper, spy };
}

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.auth = { user: { id: 'u1' }, rolesLoaded: true };
});

describe('parseLinkResult', () => {
  it('sucesso devolve id e encaixe', () => {
    expect(parseLinkResult({ success: true, id: 'c1', fit: { gap_min_mm: 3 } })).toEqual({
      ok: true,
      id: 'c1',
      fit: { gap_min_mm: 3 },
    });
  });

  it("'Não cabe' vira aviso com a folga", () => {
    const r = parseLinkResult({ success: false, error: 'Não cabe', fit: { gap_min_mm: -4 } });
    expect(r).toMatchObject({ ok: false, reason: 'nao_cabe', fit: { gap_min_mm: -4 } });
    expect(!r.ok && r.message).toBe('Essa caixa não comporta o produto.');
  });

  it('outro erro da RPC e resposta fora do formato viram erro', () => {
    expect(parseLinkResult({ success: false, error: 'Produto não encontrado: x' })).toMatchObject({
      ok: false,
      reason: 'erro',
      message: 'Produto não encontrado: x',
    });
    expect(parseLinkResult(null)).toMatchObject({ ok: false, reason: 'erro' });
  });
});

describe('useLinkPackaging', () => {
  it('chama a RPC como vínculo manual e invalida cobertura, lacunas e resumo', async () => {
    mocks.rpc.mockResolvedValue({ data: { success: true, id: 'c1', fit: {} }, error: null });
    const { wrapper, spy } = criarWrapper();
    const { result } = renderHook(() => useLinkPackaging(), { wrapper });

    result.current.mutate({ productId: 'p1', packagingId: 'k1', recommended: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.rpc).toHaveBeenCalledWith('fn_add_packaging_compatibility', {
      p_product_id: 'p1',
      p_packaging_id: 'k1',
      p_source: 'manual',
      p_recommended: true,
    });
    const chaves = spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(chaves).toEqual([
      '["packaging-coverage"]',
      '["packaging-gaps"]',
      '["product-packaging-summary"]',
    ]);
  });

  it("'Não cabe' não invalida nada", async () => {
    mocks.rpc.mockResolvedValue({
      data: { success: false, error: 'Não cabe', fit: { gap_min_mm: -2 } },
      error: null,
    });
    const { wrapper, spy } = criarWrapper();
    const { result } = renderHook(() => useLinkPackaging(), { wrapper });

    result.current.mutate({ productId: 'p1', packagingId: 'k1' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toMatchObject({ ok: false, reason: 'nao_cabe' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('erro de permissão do banco rejeita a mutação', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy', code: '42501' },
    });
    const { wrapper } = criarWrapper();
    const { result } = renderHook(() => useLinkPackaging(), { wrapper });

    result.current.mutate({ productId: 'p1', packagingId: 'k1' });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useProductAccessories', () => {
  it('devolve as regras da categoria do produto', async () => {
    const linhas = [
      {
        accessory_category_id: 'c1',
        accessory_category_name: 'Canetas',
        relationship_type: 'Embalagem',
        display_label: 'Escolha a embalagem (opcional)',
        is_required: false,
      },
    ];
    mocks.rpc.mockResolvedValue({ data: linhas, error: null });
    const { wrapper } = criarWrapper();
    const { result } = renderHook(() => useProductAccessories('p1'), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(linhas));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_product_accessories', { p_product_id: 'p1' });
  });

  it('erro da RPC vira lista vazia (silencioso)', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { wrapper } = criarWrapper();
    const { result } = renderHook(() => useProductAccessories('p1'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it('não consulta sem produto, mas consulta sem sessão (RPC pública)', () => {
    // useProductAccessories.ts:11 decide que a RPC é pública: a página de produto
    // é consultável sem login, diferente de useProductPackagingFlags (dado
    // interno), que exige sessão. O único gate aqui é ter o produto.
    mocks.auth = { user: null, rolesLoaded: true };
    const { wrapper } = criarWrapper();
    renderHook(() => useProductAccessories(undefined), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();

    renderHook(() => useProductAccessories('p1'), { wrapper });
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_product_accessories', {
      p_product_id: 'p1',
    });
  });
});

describe('parseProductPackagingSummary / useProductPackagingSummary', () => {
  const bruto = {
    included: [
      {
        id: 'i1',
        name: 'Estojo',
        material: 'Metal',
        color: 'Preto',
        can_customize: true,
        can_disable: false,
        has_cradle: true,
        dims_internal: { h: 2, w: 3, l: 15 },
        areas_count: 2,
        techniques: ['Laser', 'Tampografia'],
      },
    ],
    compatible: [
      {
        packaging_id: 'k1',
        sku: 'CX1',
        name: 'Caixa',
        fit_rating: 'good',
        gap_min_mm: '4.5',
        recommended: true,
        same_supplier: false,
        supplier: 'Asia',
        price: null,
      },
    ],
    has_packaging: true,
    has_options: true,
  };

  it('normaliza inclusas e compatíveis (preço null fica null)', () => {
    const r = parseProductPackagingSummary(bruto);
    expect(r.included[0]).toMatchObject({
      name: 'Estojo',
      can_customize: true,
      has_cradle: true,
      dims_internal: { h: 2, w: 3, l: 15 },
      techniques: ['Laser', 'Tampografia'],
    });
    expect(r.compatible[0]).toMatchObject({ gap_min_mm: 4.5, price: null, fit_rating: 'good' });
    expect(r.has_packaging && r.has_options).toBe(true);
  });

  it("'Produto não encontrado' vira erro", () => {
    expect(() => parseProductPackagingSummary({ error: 'Produto não encontrado' })).toThrow(
      'Produto não encontrado',
    );
  });

  it('só consulta quando habilitado (modal aberto)', async () => {
    mocks.rpc.mockResolvedValue({ data: bruto, error: null });
    const { wrapper } = criarWrapper();
    renderHook(() => useProductPackagingSummary('p1', false), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();

    const { result } = renderHook(() => useProductPackagingSummary('p1', true), { wrapper });
    await waitFor(() => expect(result.current.data?.included).toHaveLength(1));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_get_product_packaging_summary', {
      p_product_id: 'p1',
    });
  });
});

describe('parsePackagingFlags / useProductPackagingFlags', () => {
  it('lê as flags da RPC', () => {
    expect(
      parsePackagingFlags({
        has_included: true,
        has_optional: false,
        has_required: true,
        packaging_count: 2,
      }),
    ).toEqual({ has_included: true, has_optional: false, has_required: true, packaging_count: 2 });
    expect(parsePackagingFlags('x')).toBeNull();
  });

  it('consulta com sessão e devolve null quando a RPC falha', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'denied' } });
    const { wrapper } = criarWrapper();
    const { result } = renderHook(() => useProductPackagingFlags('p1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledWith('fn_product_has_packaging', { p_product_id: 'p1' });
  });

  it('não consulta sem sessão', () => {
    mocks.auth = { user: null, rolesLoaded: true };
    const { wrapper } = criarWrapper();
    renderHook(() => useProductPackagingFlags('p1'), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
