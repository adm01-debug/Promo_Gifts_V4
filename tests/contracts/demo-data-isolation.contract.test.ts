import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDemoMode } from '@/pages/trends/trends-mock';

const originalUrl = window.location.href;
const productMatchPage = readFileSync(
  resolve(process.cwd(), 'src/pages/products/ProductMatchPage.tsx'),
  'utf8',
);

afterEach(() => {
  window.history.replaceState({}, '', originalUrl);
  vi.unstubAllEnvs();
});

describe('contract: isolamento de dados demonstrativos', () => {
  it('ativa Trends demo somente para ?demo=1', () => {
    window.history.replaceState({}, '', '/tendencias');
    expect(isDemoMode()).toBe(false);

    window.history.replaceState({}, '', '/tendencias?demo=0');
    expect(isDemoMode()).toBe(false);

    window.history.replaceState({}, '', '/tendencias?demo=1');
    expect(isDemoMode()).toBe(true);
  });

  it('ignora ?demo=1 fora do build de desenvolvimento', () => {
    vi.stubEnv('DEV', false);
    window.history.replaceState({}, '', '/tendencias?demo=1');
    expect(isDemoMode()).toBe(false);
  });

  // O fallback de mock saiu junto com src/data/mock-match-products.ts (commit d2c7b80d2c,
  // PR #5003 — "remove artefatos mortos"). A página passou a ler só o banco, então o
  // contrato agora é a ausência do mock, não o seu confinamento a DEV.
  it('mantém ProductMatch sem dados fictícios', () => {
    expect(productMatchPage).not.toContain('MOCK_MATCH_PRODUCTS');
    expect(productMatchPage).toContain('const browseProducts = dbProducts');
  });
});
