/**
 * E193 ? guarda anti-producao do e2e mock.
 *
 * O modo mock (E2E_MOCK_AUTH=1) nunca pode alcançar o Supabase de producao.
 * Este teste fixa o detector e prova que a fixture liga a guarda e falha o
 * teste quando houve trafego para o host real.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assertNoProductionTraffic,
  isLaboratory,
  isProductionUrl,
  PRODUCTION_HOSTS,
} from '../../helpers/mock-auth';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

describe('e2e mock ? producao bloqueada', () => {
  it('reconhece o host de producao do catalogo', () => {
    expect(PRODUCTION_HOSTS).toContain('doufsxqlfjyuvxuezpln.supabase.co');
    expect(isProductionUrl('https://doufsxqlfjyuvxuezpln.supabase.co/rest/v1/products')).toBe(true);
    expect(isProductionUrl('https://doufsxqlfjyuvxuezpln.supabase.co/auth/v1/user')).toBe(true);
  });

  it('nao bloqueia o laboratorio local', () => {
    expect(isProductionUrl('http://127.0.0.1:8198/rest/v1/products')).toBe(false);
    expect(isProductionUrl('http://localhost:8199/produtos')).toBe(false);
    expect(isProductionUrl('nao-e-url')).toBe(false);
  });

  it('falha o teste quando houve trafego para producao', () => {
    expect(() => assertNoProductionTraffic([])).not.toThrow();
    expect(() =>
      assertNoProductionTraffic(['GET https://doufsxqlfjyuvxuezpln.supabase.co/rest/v1/products']),
    ).toThrow(/doufsxqlfjyuvxuezpln\.supabase\.co/);
  });

  it('fixture liga a guarda e verifica as violacoes no fim do teste', () => {
    const base = readFileSync(path.join(ROOT, 'e2e/fixtures/test-base.ts'), 'utf8');
    expect(base).toContain('await installProductionGuard(page)');
    expect(base).toContain('assertNoProductionTraffic(productionViolations)');
  });
  it('guarda so liga quando a aplicacao aponta para o Supabase local', () => {
    const antes = process.env.E2E_LAB_SUPABASE;
    try {
      delete process.env.E2E_LAB_SUPABASE;
      expect(isLaboratory()).toBe(false);
      process.env.E2E_LAB_SUPABASE = 'http://127.0.0.1:8198';
      expect(isLaboratory()).toBe(true);
      process.env.E2E_LAB_SUPABASE = 'https://doufsxqlfjyuvxuezpln.supabase.co';
      expect(isLaboratory()).toBe(false);
    } finally {
      if (antes === undefined) delete process.env.E2E_LAB_SUPABASE;
      else process.env.E2E_LAB_SUPABASE = antes;
    }
  });
});
