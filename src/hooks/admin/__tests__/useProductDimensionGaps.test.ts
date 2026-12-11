/**
 * Contrato de leitura do cadastro incompleto de frete: filtros das contagens,
 * união das três consultas da fila e rótulo do que falta.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

const dbInvokeMock = vi.fn();

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (...args: unknown[]) => dbInvokeMock(...args),
}));

// `useQuery` devolve as próprias opções: o teste executa só a `queryFn`,
// sem montar React nem precisar de QueryClientProvider.
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  camposFaltando,
  type DimensionCoverage,
  type DimensionGapRow,
} from '../useProductDimensionGaps';

beforeEach(() => {
  dbInvokeMock.mockReset();
});

/** Os hooks devolvem as opções de `useQuery` (ver mock acima). */
function extrairQueryFn<R>(resultado: unknown): () => Promise<R> {
  const opts = resultado as { queryFn?: () => Promise<R> };
  if (typeof opts?.queryFn !== 'function') throw new Error('queryFn não encontrada');
  return opts.queryFn;
}

describe('camposFaltando', () => {
  it('nomeia cada medida ausente', () => {
<<<<<<< HEAD
    expect(camposFaltando({ width_cm: null, height_cm: 2, length_cm: 3, weight_gr: '10' })).toEqual(
      ['largura'],
    );
    expect(
      camposFaltando({ width_cm: 1, height_cm: null, length_cm: null, weight_gr: null }),
    ).toEqual(['altura', 'comprimento', 'peso']);
  });

  it('trata peso vazio ou zero como ausente e peso válido como presente', () => {
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_gr: '  ' })).toEqual([
      'peso',
    ]);
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_gr: '0' })).toEqual([
      'peso',
    ]);
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_gr: '250' })).toEqual(
      [],
    );
=======
    expect(camposFaltando({ width_cm: null, height_cm: 2, length_cm: 3, weight_g: 10 })).toEqual([
      'largura',
    ]);
    expect(
      camposFaltando({ width_cm: 1, height_cm: null, length_cm: null, weight_g: null }),
    ).toEqual(['altura', 'comprimento', 'peso']);
  });

  it('trata peso negativo ou zero como ausente e peso válido como presente', () => {
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_g: -1 })).toEqual([
      'peso',
    ]);
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_g: 0 })).toEqual([
      'peso',
    ]);
    expect(camposFaltando({ width_cm: 1, height_cm: 1, length_cm: 1, weight_g: 250 })).toEqual([]);
>>>>>>> origin/claude/fix-pr4536-261209-1900
  });
});

describe('contrato das consultas', () => {
  it('as contagens só pedem produtos ativos, com count exato e uma linha', async () => {
    const { useDimensionCoverage } = await import('../useProductDimensionGaps');
    const queryFn = extrairQueryFn<DimensionCoverage>(useDimensionCoverage());
    dbInvokeMock.mockResolvedValue({ records: [], count: 9 });

    const r = await queryFn();

    expect(dbInvokeMock).toHaveBeenCalledTimes(5);
    for (const [arg] of dbInvokeMock.mock.calls) {
      const opts = arg as Record<string, unknown>;
      expect(opts.table).toBe('products');
      expect(opts.countMode).toBe('exact');
      expect(opts.limit).toBe(1);
      expect((opts.filters as Record<string, unknown>).is_active).toBe(true);
    }
    const colunas = dbInvokeMock.mock.calls.map(
      ([a]) => Object.keys((a as { filters: Record<string, unknown> }).filters)[1],
    );
<<<<<<< HEAD
    expect(colunas).toEqual([undefined, 'width_cm', 'height_cm', 'length_cm', 'weight_gr']);
=======
    expect(colunas).toEqual([undefined, 'width_cm', 'height_cm', 'length_cm', 'weight_g']);
>>>>>>> origin/claude/fix-pr4536-261209-1900
    expect(r.ativos).toBe(9);
  });

  it('a fila une as três consultas sem repetir produto e marca o que falta', async () => {
    const { useProductsMissingDimensions } = await import('../useProductDimensionGaps');
    const queryFn = extrairQueryFn<DimensionGapRow[]>(useProductsMissingDimensions('caneca'));

    const semLargura = {
      id: 'p-1',
      name: 'Caneca',
      sku: 'SKU-1',
      supplier_reference: 'REF-1',
      width_cm: null,
      height_cm: 9,
      length_cm: 9,
<<<<<<< HEAD
      weight_gr: '300',
=======
      weight_g: 300,
>>>>>>> origin/claude/fix-pr4536-261209-1900
    };
    const semComprimento = {
      id: 'p-2',
      name: 'Agenda',
      sku: 'SKU-2',
      supplier_reference: null,
      width_cm: 15,
      height_cm: 21,
      length_cm: null,
<<<<<<< HEAD
      weight_gr: null,
=======
      weight_g: null,
>>>>>>> origin/claude/fix-pr4536-261209-1900
    };
    dbInvokeMock
      .mockResolvedValueOnce({ records: [semLargura], count: null })
      .mockResolvedValueOnce({ records: [semLargura], count: null })
      .mockResolvedValueOnce({ records: [semComprimento], count: null });

    const rows = await queryFn();

    expect(dbInvokeMock).toHaveBeenCalledTimes(3);
    const filtros = dbInvokeMock.mock.calls.map(
      ([a]) => (a as { filters: Record<string, unknown> }).filters,
    );
    expect(filtros[0]).toMatchObject({ is_active: true, width_cm: null, _search: 'caneca' });
    expect(filtros[1]).toMatchObject({ is_active: true, height_cm: null });
    expect(filtros[2]).toMatchObject({ is_active: true, length_cm: null });

    // p-1 veio em duas consultas e aparece uma vez; ordem alfabética.
    expect(rows.map((r) => r.id)).toEqual(['p-2', 'p-1']);
    expect(rows[0].faltando).toEqual(['comprimento', 'peso']);
    expect(rows[1].faltando).toEqual(['largura']);
    expect(rows[1].supplierReference).toBe('REF-1');
  });

  it('sem termo de busca não manda _search', async () => {
    const { useProductsMissingDimensions } = await import('../useProductDimensionGaps');
    const queryFn = extrairQueryFn<DimensionGapRow[]>(useProductsMissingDimensions('   '));
    dbInvokeMock.mockResolvedValue({ records: [], count: null });

    await queryFn();
    const filters = (dbInvokeMock.mock.calls[0][0] as { filters: Record<string, unknown> }).filters;
    expect('_search' in filters).toBe(false);
  });
});
