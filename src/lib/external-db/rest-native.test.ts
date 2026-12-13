/**
 * Testes do REST nativo — traps de vazio silencioso A1 + A2 (PR draft).
 *
 * Cobre:
 *  - A1: _search em tabela whitelisted SEM coluna de busca → serve query base (sem ilike, sem 400).
 *  - A2: filtro array VAZIO → short-circuit { records: [], count: 0 } sem ir à rede.
 *  - F2: _search vazio/whitespace/não-string → "sem busca" (não derruba a query, sem ilike).
 *  - F3: _search:[] é removido ANTES do scan de array vazio (não vira short-circuit).
 *  - F4: A2 tem precedência sobre _search.
 *  - Regressão: _search em 'products' continua aplicando ilike('name', '%termo%').
 *  - Elegibilidade: whitelisted é elegível com/sem coluna de busca; não-whitelisted é inelegível.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { InvokeOptions } from './bridge';

// Mocks das dependências de módulo (hoisted p/ vi.mock poder referenciá-los).
const { fromMock, loggerMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  loggerMock: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: fromMock } }));
vi.mock('@/lib/logger', () => ({ logger: loggerMock }));
vi.mock('./silent-empty-report', () => ({ reportSilentEmpty: vi.fn() }));
vi.mock('@/lib/telemetry/bridgeCallMetrics', () => ({
  recordBridgeCall: vi.fn(),
  estimatePayloadBytes: vi.fn(() => 0),
}));
vi.mock('@/lib/telemetry/requestId', () => ({ newRequestId: vi.fn(() => 'req-test') }));

import {
  isRestNativeEligible,
  executeRestNativeSelect,
  executeRestNativeWrite,
  EmptyWriteScopeError,
} from './rest-native';

type CannedResult = {
  data: unknown[] | null;
  error: { message: string } | null;
  count: number | null;
};

/** Cria um stub encadeável que registra cada chamada e resolve para `result`. */
function makeQueryStub(result: CannedResult) {
  const calls: Record<string, unknown[][]> = {};
  const stub: Record<string, unknown> = {};
  const record = (name: string, args: unknown[]) => {
    (calls[name] ||= []).push(args);
    return stub;
  };
  for (const m of [
    'select',
    'eq',
    'in',
    'is',
    'gte',
    'lte',
    'gt',
    'lt',
    'like',
    'ilike',
    'neq',
    'not',
    'order',
    'range',
  ]) {
    stub[m] = (...args: unknown[]) => record(m, args);
  }
  // Thenable: `await query` resolve para o resultado canônico.
  stub.then = (resolve: (v: CannedResult) => unknown) => Promise.resolve(result).then(resolve);
  stub.__calls = calls;
  return stub as Record<string, (...a: unknown[]) => unknown> & {
    __calls: Record<string, unknown[][]>;
  };
}

/**
 * Stub de ESCRITA — a cadeia comeca por `update`/`delete`/`insert`/`upsert` no proprio
 * builder da tabela, nao em `.select()`. Registra as chamadas para provar que nenhuma
 * query chegou a ser montada quando o escopo e vazio.
 */
function makeWriteStub(result: CannedResult = { data: [], error: null, count: null }) {
  const calls: Record<string, unknown[][]> = {};
  const chain: Record<string, unknown> = {};
  const record = (name: string, args: unknown[]) => {
    (calls[name] ||= []).push(args);
    return chain;
  };
  for (const m of ['eq', 'in', 'is', 'gte', 'lte', 'gt', 'lt', 'like', 'ilike', 'neq', 'not']) {
    chain[m] = (...args: unknown[]) => record(m, args);
  }
  chain.select = (...args: unknown[]) => {
    record('select', args);
    return chain;
  };
  chain.then = (resolve: (v: CannedResult) => unknown) => Promise.resolve(result).then(resolve);
  const table = {
    update: (...args: unknown[]) => record('update', args),
    delete: (...args: unknown[]) => record('delete', args),
    insert: (...args: unknown[]) => record('insert', args),
    upsert: (...args: unknown[]) => record('upsert', args),
  };
  Object.defineProperty(table, '__calls', { value: calls, enumerable: false });
  return table as unknown as Record<string, (...a: unknown[]) => unknown> & {
    __calls: Record<string, unknown[][]>;
  };
}

beforeEach(() => {
  fromMock.mockReset();
  loggerMock.warn.mockReset();
  loggerMock.debug.mockReset();
});

describe('isRestNativeEligible', () => {
  it('whitelisted COM coluna de busca → elegível mesmo com _search', () => {
    expect(
      isRestNativeEligible({ table: 'products', operation: 'select', filters: { _search: 'x' } }),
    ).toBe(true);
  });

  it('A1: whitelisted SEM coluna de busca → continua elegível com _search', () => {
    expect(
      isRestNativeEligible({
        table: 'product_images',
        operation: 'select',
        filters: { _search: 'x' },
      }),
    ).toBe(true);
  });

  it('não-whitelisted → inelegível', () => {
    expect(isRestNativeEligible({ table: 'orders', operation: 'select' } as InvokeOptions)).toBe(
      false,
    );
  });

  it('operação de escrita → inelegível', () => {
    expect(isRestNativeEligible({ table: 'products', operation: 'insert' } as InvokeOptions)).toBe(
      false,
    );
  });
});

describe('executeRestNativeSelect — _search (A1 / F2 / regressão)', () => {
  it('regressão: _search em products aplica ilike(name)', async () => {
    const stub = makeQueryStub({ data: [{ id: '1', name: 'X' }], error: null, count: null });
    fromMock.mockReturnValue(stub);
    const res = await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { _search: 'abc' },
    });
    expect(fromMock).toHaveBeenCalledWith('v_products_public'); // alias aplicado
    expect(stub.__calls.ilike?.[0]).toEqual(['name', '%abc%']);
    expect(res.records).toHaveLength(1);
  });

  it('A1: _search em product_images NÃO aplica ilike e serve filtros base', async () => {
    const stub = makeQueryStub({ data: [{ id: 'i1' }], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'product_images',
      operation: 'select',
      filters: { _search: 'abc', product_id: 'p1' },
    });
    expect(fromMock).toHaveBeenCalledWith('product_images');
    expect(stub.__calls.ilike).toBeUndefined(); // sem ilike → sem 400
    expect(stub.__calls.eq?.[0]).toEqual(['product_id', 'p1']); // filtro base aplicado
    expect(loggerMock.warn).toHaveBeenCalledTimes(1); // diagnóstico visível
  });

  it('F2: _search só-whitespace em products → sem ilike, query roda', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { _search: '   ' },
    });
    expect(stub.__calls.ilike).toBeUndefined();
    expect(fromMock).toHaveBeenCalled();
  });

  it('F2: _search não-string em products → sem ilike, query roda', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { _search: 42 as unknown as string },
    });
    expect(stub.__calls.ilike).toBeUndefined();
    expect(fromMock).toHaveBeenCalled();
  });
});

describe('executeRestNativeSelect — array vazio (A2 / F3 / F4)', () => {
  it('A2: filtro array vazio → short-circuit { [], 0 } SEM rede', async () => {
    await expect(
      executeRestNativeSelect({
        table: 'products',
        operation: 'select',
        filters: { category_id: [] },
      }),
    ).resolves.toEqual({ records: [], count: 0 });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('A2: array vazio em coluna uuid (id) → short-circuit, nunca 400', async () => {
    await expect(
      executeRestNativeSelect({
        table: 'product_variants',
        operation: 'select',
        filters: { id: [] },
      }),
    ).resolves.toEqual({ records: [], count: 0 });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('F4: A2 tem precedência sobre _search (array vazio + _search) → { [], 0 }', async () => {
    const res = await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { _search: 'abc', category_id: [] },
    });
    expect(res).toEqual({ records: [], count: 0 });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('F3: _search:[] é removido antes do scan → NÃO vira short-circuit de array vazio', async () => {
    const stub = makeQueryStub({ data: [{ id: '1' }], error: null, count: null });
    fromMock.mockReturnValue(stub);
    const res = await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { _search: [] as unknown as string },
    });
    expect(fromMock).toHaveBeenCalled(); // query roda (não houve short-circuit)
    expect(stub.__calls.ilike).toBeUndefined(); // _search:[] não é string → sem ilike
    expect(res.records).toHaveLength(1);
  });

  it('array NÃO-vazio continua virando filtro .in()', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { category_id: ['a', 'b'] },
    });
    expect(fromMock).toHaveBeenCalled();
    expect(stub.__calls.in?.[0]).toEqual(['category_id', ['a', 'b']]);
  });
});

describe('executeRestNativeSelect — faixa de pre\u00e7o (between)', () => {
  it('between com piso e teto vira gte + lte na mesma coluna', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { sale_price: { op: 'between', value: [10, 50] } },
    });
    expect(stub.__calls.gte?.[0]).toEqual(['sale_price', 10]);
    expect(stub.__calls.lte?.[0]).toEqual(['sale_price', 50]);
  });

  it('between sem piso aplica s\u00f3 o teto', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { sale_price: { op: 'between', value: [null, 50] } },
    });
    expect(stub.__calls.gte).toBeUndefined();
    expect(stub.__calls.lte?.[0]).toEqual(['sale_price', 50]);
  });
});

describe('executeRestNativeSelect — not.* filters (parsePostgrestString)', () => {
  it('not.eq: chama query.not(col, "eq", val)', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { status: 'not.eq.inactive' },
    });
    expect(stub.__calls.not?.[0]).toEqual(['status', 'eq', 'inactive']);
  });

  it('not.in: chama query.not(col, "in", "(a,b,c)")', async () => {
    const stub = makeQueryStub({ data: [], error: null, count: null });
    fromMock.mockReturnValue(stub);
    await executeRestNativeSelect({
      table: 'products',
      operation: 'select',
      filters: { category_id: 'not.in.(a,b,c)' },
    });
    expect(stub.__calls.not?.[0]).toEqual(['category_id', 'in', '(a,b,c)']);
  });
});

describe('executeRestNativeWrite — escopo array vazio (issue #537)', () => {
  it('update com filters:{id:[]} → EmptyWriteScopeError, sem tocar a rede', async () => {
    const table = makeWriteStub();
    fromMock.mockReturnValue(table);
    await expect(
      executeRestNativeWrite({
        table: 'products',
        operation: 'update',
        filters: { id: [] },
        data: { name: 'x' },
      }),
    ).rejects.toBeInstanceOf(EmptyWriteScopeError);
    expect(fromMock).not.toHaveBeenCalled();
    expect(table.__calls.update).toBeUndefined();
  });

  it('delete com filters:{id:[]} → EmptyWriteScopeError, sem tocar a rede', async () => {
    const table = makeWriteStub();
    fromMock.mockReturnValue(table);
    await expect(
      executeRestNativeWrite({
        table: 'products',
        operation: 'delete',
        filters: { id: [] },
      }),
    ).rejects.toBeInstanceOf(EmptyWriteScopeError);
    expect(fromMock).not.toHaveBeenCalled();
    expect(table.__calls.delete).toBeUndefined();
  });

  it('o erro nomeia tabela, operacao e coluna culpada', async () => {
    fromMock.mockReturnValue(makeWriteStub());
    const err = await executeRestNativeWrite({
      table: 'products',
      operation: 'update',
      filters: { category_id: [] },
      data: { name: 'x' },
    }).catch((e) => e);
    expect(err).toBeInstanceOf(EmptyWriteScopeError);
    expect(err.code).toBe('REST_NATIVE_EMPTY_WRITE_SCOPE');
    expect(err.table).toBe('products');
    expect(err.operation).toBe('update');
    expect(err.column).toBe('category_id');
  });

  it('nunca vira mutacao em massa: sentinel __no_match__ nao chega a query', async () => {
    const table = makeWriteStub();
    fromMock.mockReturnValue(table);
    await executeRestNativeWrite({
      table: 'products',
      operation: 'delete',
      filters: { id: [], status: 'active' },
    }).catch(() => undefined);
    const tudo = JSON.stringify(table.__calls);
    expect(tudo).not.toContain('__no_match__');
  });

  it('guard de massa continua valendo: update sem filtro nem id → erro', async () => {
    fromMock.mockReturnValue(makeWriteStub());
    await expect(
      executeRestNativeWrite({ table: 'products', operation: 'update', data: { name: 'x' } }),
    ).rejects.toThrow(/mass mutation guard/);
  });

  // Caso trazido da PR #4553 (autor original) — exercita o caminho `options.id`,
  // que monta o escopo por `.eq('id', ...)` em vez de `filters`, e combina com um
  // filtro array NAO-vazio. Prova que o guard nao e largo demais nesse caminho.
  it('id + filtro array nao-vazio continua passando e aplica os dois', async () => {
    const table = makeWriteStub({ data: [{ id: 'a' }], error: null, count: null });
    fromMock.mockReturnValue(table!);
    const r = await executeRestNativeWrite({
      table: 'products',
      operation: 'update',
      id: 'a',
      data: { status: 'active' },
      filters: { category_id: ['c1'] },
    });
    expect(table!.__calls.eq?.[0]).toEqual(['id', 'a']);
    expect(table!.__calls.in?.[0]).toEqual(['category_id', ['c1']]);
    expect(r.count).toBe(1);
  });

  it('filtro array NAO-vazio segue normal (nao regride)', async () => {
    const table = makeWriteStub({ data: [{ id: 'a' }], error: null, count: null });
    fromMock.mockReturnValue(table);
    const res = await executeRestNativeWrite({
      table: 'products',
      operation: 'update',
      filters: { id: ['a'] },
      data: { name: 'x' },
    });
    expect(table.__calls.in?.[0]).toEqual(['id', ['a']]);
    expect(res.count).toBe(1);
  });
});
