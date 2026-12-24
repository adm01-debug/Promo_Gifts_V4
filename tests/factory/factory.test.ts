import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  belongsToNamespace,
  buildRecords,
  dataset,
  datasetSize,
  daysFromNow,
  isoOffset,
  namespacePrefix,
  now,
  nowIso,
  resetClock,
  resetTargets,
  setClock,
  stableHash,
  stableInt,
  testCode,
  testEmail,
  testId,
  testUuid,
} from './index';

const RUN = 'run-abc';
const WORKER = '3';

/**
 * O módulo lê `process.env` na chamada (não no import), então basta trocar
 * as variáveis antes de cada asserção.
 */
function setEnv(run: string | undefined, worker: string | undefined, datasetName?: string) {
  if (run === undefined) delete process.env.TEST_RUN_ID;
  else process.env.TEST_RUN_ID = run;
  if (worker === undefined) delete process.env.TEST_WORKER_ID;
  else process.env.TEST_WORKER_ID = worker;
  if (datasetName === undefined) delete process.env.TEST_DATASET;
  else process.env.TEST_DATASET = datasetName;
}

function clearFixedNow() {
  delete process.env.TEST_FIXED_NOW;
}

beforeEach(() => {
  setEnv(RUN, WORKER);
  clearFixedNow();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-15T12:00:00.000Z'));
  resetClock();
});

afterEach(() => {
  vi.useRealTimers();
  resetClock();
  setEnv(undefined, undefined, undefined);
  clearFixedNow();
});

describe('Q24 — namespace por RUN_ID + WORKER_ID', () => {
  it('compõe o namespace com run e worker', () => {
    expect(namespacePrefix()).toBe('run-abc-w3');
  });

  it('separa workers — o mesmo label vira registro distinto', () => {
    const a = testId('quote', { label: 'pagamento' });
    setEnv(RUN, '4');
    const b = testId('quote', { label: 'pagamento' });
    expect(a).not.toBe(b);
    expect(belongsToNamespace(a)).toBe(false);
    expect(belongsToNamespace(b)).toBe(true);
  });

  it('separa execuções — mesmo worker, run diferentes não colidem', () => {
    const a = testId('sku', { label: 'x' });
    setEnv('run-outro', WORKER);
    expect(testId('sku', { label: 'x' })).not.toBe(a);
  });

  it('é estável dentro da mesma run/worker', () => {
    expect(testId('sku', { label: 'x', index: 2 })).toBe(testId('sku', { label: 'x', index: 2 }));
  });

  it('index 0 não é concatenado; index > 0 é', () => {
    expect(testId('t')).toBe('t-run-abc-w3');
    expect(testId('t', { index: 0 })).toBe('t-run-abc-w3');
    expect(testId('t', { index: 7 })).toBe('t-run-abc-w3-7');
  });

  it('gera run id próprio quando TEST_RUN_ID está ausente', () => {
    setEnv(undefined, '1');
    const prefix = namespacePrefix();
    expect(prefix).toMatch(/^run-.+-w1$/);
    // Estável para o mesmo processo.
    expect(namespacePrefix()).toBe(prefix);
  });

  it('worker ausente vira 0', () => {
    setEnv(RUN, undefined);
    expect(namespacePrefix()).toBe('run-abc-w0');
  });
});

describe('Q24 — relógio congelável', () => {
  it('now() segue o relógio real do ambiente de teste', () => {
    expect(nowIso()).toBe('2026-03-15T12:00:00.000Z');
  });

  it('setClock congela o instante e resetClock volta ao padrão', () => {
    const frozen = new Date('2026-01-01T00:00:00.000Z');
    setClock({ now: () => new Date(frozen.getTime()) });
    expect(isoOffset(0)).toBe('2026-01-01T00:00:00.000Z');
    resetClock();
    expect(nowIso()).toBe('2026-03-15T12:00:00.000Z');
  });

  it('TEST_FIXED_NOW define o instante padrão', () => {
    process.env.TEST_FIXED_NOW = '2025-12-25T08:30:00.000Z';
    resetClock();
    expect(now().toISOString()).toBe('2025-12-25T08:30:00.000Z');
    clearFixedNow();
    resetClock();
  });

  it('daysFromNow soma dias ao relógio ativo', () => {
    expect(daysFromNow(2)).toBe('2026-03-17T12:00:00.000Z');
    expect(daysFromNow(-1)).toBe('2026-03-14T12:00:00.000Z');
  });

  it('isoOffset soma milissegundos', () => {
    expect(isoOffset(1500)).toBe('2026-03-15T12:00:01.500Z');
  });
});

describe('Q24 — valores determinísticos', () => {
  it('stableHash é reprodutível e diferente por entrada', () => {
    expect(stableHash('abc')).toBe(stableHash('abc'));
    expect(stableHash('abc')).not.toBe(stableHash('abd'));
  });

  it('stableInt fica dentro do intervalo e é reprodutível', () => {
    for (const seed of ['a', 'b', 'c', 'produto-1']) {
      const v = stableInt(seed, 5, 10);
      expect(v).toBeGreaterThanOrEqual(5);
      expect(v).toBeLessThanOrEqual(10);
      expect(v).toBe(stableInt(seed, 5, 10));
    }
  });

  it('stableInt rejeita intervalo invertido', () => {
    expect(() => stableInt('x', 10, 5)).toThrow();
  });

  it('testUuid respeita o formato v4 e é estável', () => {
    const uuid = testUuid('quote:1');
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(testUuid('quote:1')).toBe(uuid);
    expect(testUuid('quote:2')).not.toBe(uuid);
  });

  it('testEmail carrega o namespace e é válido', () => {
    expect(testEmail()).toBe('user.run-abc-w3@example.test');
    expect(testEmail('admin', 2)).toBe('admin.run-abc-w3.2@example.test');
    expect(testEmail('Admin Vendas')).toMatch(/^admin-vendas\.[a-z0-9-]+@example\.test$/);
  });

  it('testCode devolve dígitos estáveis do tamanho pedido', () => {
    const code = testCode('cnpj', 8);
    expect(code).toMatch(/^\d{8}$/);
    expect(testCode('cnpj', 8)).toBe(code);
    expect(testCode('outro', 8)).not.toBe(code);
  });
});

describe('Q24 — datasets e reset', () => {
  it('default é smoke com 1 registro', () => {
    setEnv(RUN, WORKER, undefined);
    expect(dataset()).toBe('smoke');
    expect(datasetSize()).toBe(1);
  });

  it('full gera conjunto extensivo separado do smoke', () => {
    setEnv(RUN, WORKER, 'full');
    expect(dataset()).toBe('full');
    expect(datasetSize()).toBe(25);
  });

  it('valor desconhecido de TEST_DATASET cai para smoke', () => {
    setEnv(RUN, WORKER, 'extravagante');
    expect(dataset()).toBe('smoke');
  });

  it('buildRecords cria a quantidade do dataset com ids únicos', () => {
    setEnv(RUN, WORKER, 'full');
    const rows = buildRecords((i) => ({ nome: `item-${i}` }));
    expect(rows).toHaveLength(25);
    expect(new Set(rows.map((r) => r.id)).size).toBe(25);
    expect(rows[0].nome).toBe('item-0');
    expect(rows[0]._index).toBe(0);
  });

  it('buildRecords aplica overrides sem perder o id', () => {
    const [row] = buildRecords(() => ({ nome: 'a' }), {
      count: 1,
      overrides: () => ({ nome: 'b' }),
    });
    expect(row.nome).toBe('b');
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('resetTargets só devolve o que pertence ao namespace desta run', () => {
    const mine = testId('quote', { label: 'a' });
    const other = 'quote-run-outro-w1-a';
    expect(resetTargets([mine, other])).toEqual([mine]);
    expect(belongsToNamespace(other)).toBe(false);
  });
});
