import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const ler = (caminho: string) => readFileSync(caminho, 'utf8');

describe('comemorações e endereço canônico', () => {
  it.each([
    'src/components/quotes/QuoteKanbanBoard.tsx',
    'src/pages/quotes/useQuotesListPage.ts',
    'src/pages/quotes/QuotesListPage.tsx',
  ])('%s respeita quem pediu menos movimento', (caminho) => {
    const fonte = ler(caminho);
    const chamadas = fonte.match(/confetti\(\{/g) ?? [];

    expect(chamadas.length).toBeGreaterThan(0);
    expect(fonte.match(/disableForReducedMotion: true/g)).toHaveLength(chamadas.length);
  });

  it('a busca de preço declara como canônico o caminho da própria rota', () => {
    expect(ler('src/pages/tools/AdvancedPriceSearchPage.tsx')).toContain('path="/busca-preco"');
    expect(ler('src/routes/tools-routes.tsx')).toContain('path="/busca-preco"');
  });
});
