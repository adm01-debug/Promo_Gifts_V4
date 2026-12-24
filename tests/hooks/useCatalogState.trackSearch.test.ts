/**
 * BUG-SEARCH-COUNT — regressão de `search_analytics.results_count`.
 *
 * O registro da busca acontecia no effect que sincroniza o termo vindo da URL,
 * lendo `filteredProductsRef.current` no instante da troca de termo: a contagem
 * gravada era a da busca ANTERIOR (ou 0, com o ref vazio) e o effect não
 * re-executava quando os resultados chegavam. Evidência em produção para o
 * termo "squeeze", que tem 182 produtos ativos: 7796 -> 232 -> 232 -> 5500 ->
 * 0 -> 0. Os painéis de demanda reprimida, buscas quentes e funil de conversão
 * leem essa coluna.
 *
 * O suite de render do hook está `describe.skip` por OOM de worker (ver
 * src/hooks/__tests__/useCatalogState.unit.test.tsx), então a regressão é
 * travada por análise estática do arquivo, como em outras guardas do repo.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const SOURCE = path.resolve('src/hooks/products/useCatalogState.ts');
const src = readFileSync(SOURCE, 'utf8');

/** Corpo da chamada `trackSearch({ ... })`, sem depender de indentação. */
function trackSearchCall(): string {
  const start = src.indexOf('trackSearch({');
  expect(start, 'nenhuma chamada a trackSearch encontrada').toBeGreaterThan(-1);
  const end = src.indexOf('});', start);
  expect(end, 'chamada a trackSearch sem fechamento').toBeGreaterThan(start);
  return src.slice(start, end);
}

describe('useCatalogState — registro de busca em search_analytics', () => {
  it('grava a contagem da lista já resolvida, não o ref da busca anterior', () => {
    const call = trackSearchCall();
    expect(
      call.includes('filteredProductsRef.current.length'),
      'trackSearch voltou a ler filteredProductsRef: grava a contagem da busca anterior',
    ).toBe(false);
    expect(
      call.includes('resultsCount: filteredProducts.length'),
      'trackSearch deve gravar filteredProducts.length (lista resolvida no render)',
    ).toBe(true);
  });

  it('só grava depois que o catálogo terminou de carregar', () => {
    const idx = src.indexOf('trackSearch({');
    const guardas = src.slice(Math.max(0, idx - 900), idx);
    expect(
      guardas.includes('isLoading') && guardas.includes('isInitialCatalogLoad'),
      'o effect precisa sair enquanto isLoading ou isInitialCatalogLoad forem true',
    ).toBe(true);
  });

  it('não grava o mesmo termo mais de uma vez', () => {
    expect(
      src.includes('trackedSearchTermRef'),
      'sem guarda por termo, cada re-render do catálogo gravaria uma linha nova',
    ).toBe(true);
  });
});
