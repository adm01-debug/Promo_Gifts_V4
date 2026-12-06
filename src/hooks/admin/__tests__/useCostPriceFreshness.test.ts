/**
 * Garante o contrato de leitura de `v_compras_catalogo`: corte de validade,
 * filtros das contagens e mapeamento da fila de custos vencidos.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const dbInvokeMock = vi.fn();

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (...args: unknown[]) => dbInvokeMock(...args),
}));

// `useQuery` devolve as próprias opções: assim o teste executa só a `queryFn`,
// sem montar React nem precisar de QueryClientProvider.
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  cutoffIso,
  idadeEmDias,
  type CostPriceCoverage,
  type StaleCostRow,
} from '../useCostPriceFreshness';

beforeEach(() => {
  dbInvokeMock.mockReset();
});

describe('cutoffIso', () => {
  it('subtrai a janela em dias da data informada', () => {
    const agora = new Date('2026-12-06T12:00:00.000Z');
    expect(cutoffIso(60, agora)).toBe('2026-10-07T12:00:00.000Z');
    expect(cutoffIso(30, agora)).toBe('2026-11-06T12:00:00.000Z');
  });

  it('cai para 60 dias quando a janela é inválida', () => {
    const agora = new Date('2026-12-06T12:00:00.000Z');
    expect(cutoffIso(0, agora)).toBe(cutoffIso(60, agora));
    expect(cutoffIso(Number.NaN, agora)).toBe(cutoffIso(60, agora));
    expect(cutoffIso(-5, agora)).toBe(cutoffIso(60, agora));
  });
});

describe('idadeEmDias', () => {
  it('conta dias inteiros desde a atualização', () => {
    const agora = new Date('2026-12-06T12:00:00.000Z');
    expect(idadeEmDias('2026-12-01T12:00:00.000Z', agora)).toBe(5);
    expect(idadeEmDias('2026-12-06T00:00:00.000Z', agora)).toBe(0);
  });

  it('devolve null sem data ou com data inválida', () => {
    expect(idadeEmDias(null)).toBeNull();
    expect(idadeEmDias('nao-e-data')).toBeNull();
  });
});

describe('contrato das consultas', () => {
  it('as contagens pedem count exato e só uma linha, nunca o volume todo', async () => {
    const { useCostPriceCoverage } = await import('../useCostPriceFreshness');
    const queryFn = extrairQueryFn<CostPriceCoverage>(useCostPriceCoverage(60));
    dbInvokeMock.mockResolvedValue({ records: [], count: 7 });

    const r = await queryFn();

    expect(dbInvokeMock).toHaveBeenCalledTimes(6);
    for (const [arg] of dbInvokeMock.mock.calls) {
      const opts = arg as Record<string, unknown>;
      expect(opts.table).toBe('v_compras_catalogo');
      expect(opts.countMode).toBe('exact');
      expect(opts.limit).toBe(1);
      expect(opts.select).toBe('pim_variant_id');
    }
    expect(r.total).toBe(7);
    expect(r.thresholdDias).toBe(60);
  });

  it('a fila filtra por data de corte, ordena do mais antigo e mapeia as colunas', async () => {
    const { useStaleCostRows } = await import('../useCostPriceFreshness');
    const queryFn = extrairQueryFn<StaleCostRow[]>(useStaleCostRows(60, 'caneca'));
    dbInvokeMock.mockResolvedValue({
      records: [
        {
          pim_product_id: 'p-1',
          pim_variant_id: 'v-1',
          sku: 'SKU-1',
          sku_promo: 'PROMO-1',
          name: 'Caneca',
          supplier_name: 'Fornecedor X',
          supplier_reference: 'REF-9',
          cost_price: 10.5,
          sale_price: 25,
          min_order_quantity: 50,
          min_order_value: 500,
          lead_time_days: 12,
          stock_quantity: 0,
          is_stockout: true,
          price_updated_at: '2026-03-25T17:50:04.322Z',
          price_verified_at: null,
          price_freshness_threshold_days: 60,
        },
      ],
      count: null,
    });

    const rows = await queryFn();
    const opts = dbInvokeMock.mock.calls[0][0] as Record<string, unknown>;
    const filters = opts.filters as Record<string, unknown>;

    expect(opts.table).toBe('v_compras_catalogo');
    expect(opts.limit).toBe(50);
    expect(opts.orderBy).toEqual({
      column: 'price_updated_at',
      ascending: true,
      nullsFirst: false,
    });
    expect(filters.price_updated_at).toMatchObject({ op: 'lt' });
    expect(filters._search).toBe('caneca');

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      productId: 'p-1',
      skuPromo: 'PROMO-1',
      supplierName: 'Fornecedor X',
      costPrice: 10.5,
      minOrderQuantity: 50,
      leadTimeDays: 12,
      isStockout: true,
      priceVerifiedAt: null,
    });
  });

  it('sem termo de busca não manda _search', async () => {
    const { useStaleCostRows } = await import('../useCostPriceFreshness');
    const queryFn = extrairQueryFn<StaleCostRow[]>(useStaleCostRows(60, '   '));
    dbInvokeMock.mockResolvedValue({ records: [], count: null });

    await queryFn();
    const filters = (dbInvokeMock.mock.calls[0][0] as { filters: Record<string, unknown> }).filters;
    expect('_search' in filters).toBe(false);
  });
});

/** Os hooks devolvem as opções de `useQuery` (ver mock acima). */
function extrairQueryFn<R>(resultado: unknown): () => Promise<R> {
  const opts = resultado as { queryFn?: () => Promise<R> };
  if (typeof opts?.queryFn !== 'function') throw new Error('queryFn não encontrada');
  return opts.queryFn;
}
