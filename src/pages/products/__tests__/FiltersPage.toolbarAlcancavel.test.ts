import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Guarda do P0 `critical-audit-validation.spec.ts:46`.
 *
 * A barra de ações do catálogo tinha `sm:flex-nowrap`: de 640px para cima ela
 * ficava presa numa faixa só e, com todos os controles, transbordava à direita
 * já em 1280px (a viewport do CI, `playwright.config.ts`). Como o `body` usa
 * `overflow-x: clip` (App.css) — que corta o excesso e, ao contrário de
 * `hidden`, NÃO cria área rolável — o botão "Alterar layout" ficava fora da
 * tela e inalcançável: o Playwright girava 405 vezes em
 * `element is outside of the viewport` até o timeout de 270s, e uma pessoa
 * também não tinha como chegar nele (não há barra de rolagem).
 *
 * Estes testes trancam as duas pontas do contrato.
 */

const ler = (caminho: string) => readFileSync(resolve(process.cwd(), caminho), 'utf8');

describe('a barra de ações do catálogo não pode sair da tela', () => {
  it('a linha de controles quebra em vez de transbordar', () => {
    const pagina = ler('src/pages/products/FiltersPage.tsx');
    expect(pagina).toContain('flex min-w-0 flex-wrap items-center gap-2');
    // `sm:flex-nowrap` é o que a prendia numa faixa só.
    expect(pagina).not.toContain('sm:flex-nowrap');
  });

  it('o botão de layout continua montado nessa barra', () => {
    const pagina = ler('src/pages/products/FiltersPage.tsx');
    expect(pagina).toContain('<LayoutPopover');
    const popover = ler('src/components/products/LayoutPopover.tsx');
    expect(popover).toContain('data-testid="layout-popover-trigger"');
  });

  it('o body segue com overflow-x: clip — a correção é não transbordar, não soltar a guarda', () => {
    const css = ler('src/App.css');
    expect(css).toContain('overflow-x: clip');
  });

  it('o grupo de busca, ordenacao e acoes quebra linha em vez de encolher', () => {
    const pagina = ler('src/pages/products/FiltersPage.tsx');
    // `sm:flex-none` prendia o grupo inteiro (busca + ordenacao + acoes) numa faixa de ~909px
    // em 1280px, empurrando "Selecionar"/"Layout" para fora da viewport.
    expect(pagina).toContain('flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 xl:basis-auto');
    expect(pagina).not.toContain('sm:flex-none');
    // `min-w-0` nos itens flex deixa o campo encolher antes de qualquer quebra.
    expect(pagina).toContain('className="flex-1 min-w-0"');
    const busca = ler('src/components/search/SmartSearchInput.tsx');
    expect(busca).toContain('h-11 min-w-0 border-muted-foreground/20');
  });
});
