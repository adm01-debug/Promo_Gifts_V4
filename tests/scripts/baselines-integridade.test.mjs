/**
 * As linhas de base dos gates têm de ser coerentes: JSON válido, total declarado igual à soma do
 * detalhe e data de geração real. Uma base editada à mão afrouxa o gate sem ninguém notar.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const ler = (nome) => JSON.parse(readFileSync(join(ROOT, nome), 'utf8'));
const BASES = readdirSync(ROOT).filter((n) => /^\..*baseline.*\.json$/.test(n));

const soma = (detalhe) =>
  Object.values(detalhe).reduce(
    (total, v) => total + (typeof v === 'number' ? v : Array.isArray(v) ? v.length : soma(v)),
    0,
  );

describe('linhas de base dos gates', () => {
  it('existem e são JSON válido com data de geração não futura', () => {
    expect(BASES.length).toBeGreaterThan(10);
    for (const nome of BASES) {
      const base = ler(nome);
      const data = base.generatedAt ?? base.generated_at ?? base.updatedAt;
      if (data === undefined) continue;
      expect(Number.isNaN(Date.parse(data)), nome).toBe(false);
      expect(Date.parse(data), `${nome}: ${data}`).toBeLessThanOrEqual(Date.now() + 86_400_000);
    }
  });

  it.each([
    ['.any-type-baseline.json', 'productionAnyCount'],
    ['.as-assertions-baseline.json', 'productionAsCount'],
    ['.as-unknown-baseline.json', 'productionAsUnknownCount'],
    ['.eslint-baseline.json', 'totalErrors'],
    ['.eslint-disable-baseline.json', 'productionEslintDisableCount'],
    ['.soft-delete-baseline.json', 'tablesWithoutSoftDelete'],
    ['.todo-baseline.json', 'productionTodoCount'],
    ['.tsc-baseline.json', 'totalErrors'],
  ])('%s: total declarado = soma por arquivo', (nome, campo) => {
    const base = ler(nome);
    expect(base[campo]).toBe(soma(base.counts));
  });

  it.each([
    ['.audit-credentials-baseline.json', 'issue_count', 'issues'],
    ['.invoke-direct-baseline.json', 'total', 'entries'],
    ['.toast-leaks-baseline.json', 'total', 'entries'],
  ])('%s: total declarado = número de itens', (nome, campo, lista) => {
    const base = ler(nome);
    expect(base[campo]).toBe(base[lista].length);
  });
});
