/**
 * Guarda dos pontos de montagem de componentes que já existiam prontos na main
 * e que nenhuma tela renderizava.
 *
 * Varredura dos exports de `src/`: 808 sem nenhuma menção fora do próprio
 * arquivo. Filtrando barris e tipos, sobram dezenas de componentes completos —
 * com hook, com RPC em produção e, em vários casos, com flag de feature
 * dizendo `enabled: true` — que nunca foram montados.
 *
 * O teste é de contrato textual, e não de render, de propósito: renderizar
 * `/estoque` ou `/bi` inteiras exigiria dezenas de mocks e quebraria por
 * motivos que nada têm a ver com o ponto de montagem, que é o que se quer
 * guardar. Um `<Componente` some de um arquivo numa refatoração sem nenhum
 * teste acusar — foi exatamente assim que estes dois se perderam.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(p, 'utf8');

describe('componentes prontos continuam montados', () => {
  it('a página de BI monta o botão de dossiê em PDF ao lado do resumo executivo', () => {
    const pagina = ler('src/pages/bi/BusinessIntelligencePage.tsx');
    expect(pagina).toContain("from '@/components/bi/ExportDossierButton'");
    expect(pagina).toContain('<ExportDossierButton clientId={clientId} />');
    // Os dois convivem: o resumo é 1 página, o dossiê é o relatório completo.
    expect(pagina).toContain('<ExecutiveSummaryButton');
  });

  it('/estoque monta o painel preditivo de ruptura', () => {
    const pagina = ler('src/pages/admin/StockDashboardPage.tsx');
    expect(pagina).toContain("import('@/components/inventory/risk/RupturePanelEma')");
    expect(pagina).toContain('<RupturePanelEma focusedLevel={emaActiveLevel} />');
  });

  it('a flag que promete o painel de ruptura continua ligada', () => {
    // Se alguém desligar a flag, o painel vira <OptInEmpty /> e a montagem
    // acima passa a não mostrar nada. O teste acusa a divergência entre o que
    // a flag promete e o que a tela entrega.
    const flags = ler('src/lib/feature-flags.ts');
    const trecho = flags.slice(flags.indexOf('useEmaRupture:'));
    expect(trecho.slice(0, 200)).toContain('enabled: true');
  });

  it('o invalidateQueries de ruptura e o painel moram na mesma página', () => {
    // O invalidate já existia antes da montagem: era a prova de que o painel
    // deveria estar aqui. Se um sair sem o outro, o cache fica órfão de novo.
    const pagina = ler('src/pages/admin/StockDashboardPage.tsx');
    expect(pagina).toContain("queryKey: ['rupture-alerts']");
    expect(pagina).toContain('<RupturePanelEma focusedLevel={emaActiveLevel} />');
  });
  it('o resumo de preço do orçamento mostra a margem aparente vs real', () => {
    // O vendedor fechava o preço sem ver a margem: o badge existia e nunca
    // era montado. Fica junto do NegotiationMarkupCard, que é o que altera a
    // margem real.
    const pricing = ler('src/components/quotes/QuoteBuilderSummaryPricing.tsx');
    expect(pricing).toContain("from '@/components/quotes/MarginInsightBadge'");
    expect(pricing).toContain('<MarginInsightBadge');
    expect(pricing).toContain('realMarginPercent={realDiscountPercent}');
    expect(pricing).toContain('markupPercent={negotiationMarkup ?? 0}');
  });

  it('o comparador oferece modo foco e o painel de atalhos', () => {
    // O CSS `body.compare-focus-mode` estava pronto no index.css e o hook
    // useComparisonShortcuts ja respondia a D/R, mas nenhum dos dois botoes
    // era montado: as teclas nao existiam para o usuario.
    const pagina = ler('src/pages/products/ComparePage.tsx');
    expect(pagina).toContain('<FocusModeToggle />');
    expect(pagina).toContain('<ComparisonShortcutsCheatsheet />');
    const css = ler('src/index.css');
    expect(css).toContain('body.compare-focus-mode');
  });
});

describe('cross-sell do QuickView continua ligado', () => {
  it('o detalhe do produto monta o card de "frequentemente orçado em conjunto"', () => {
    const quickView = ler('src/components/products/ProductQuickView.tsx');
    expect(quickView).toContain("from './quick-view/QuickViewBundleSuggestions'");
    expect(quickView).toContain('<QuickViewBundleSuggestions productId={product.id}');
    // O card só mostra o botão "+" quando recebe onAdd: sem isso vira painel inerte.
    expect(quickView).toContain('onAddToCart={onAddToCart}');
  });

  it('o wrapper repassa o clique para o carrinho', () => {
    const wrapper = ler('src/components/products/quick-view/QuickViewBundleSuggestions.tsx');
    expect(wrapper).toContain("from '@/components/cart/BundleSuggestionCard'");
    expect(wrapper).toContain('onAdd={onAddToCart');
  });
});
describe('tabs ricas dos carrinhos continuam ligadas', () => {
  it('o workspace de carrinhos monta a barra de tabs', () => {
    const pagina = ler('src/pages/products/SellerCartsPage.tsx');
    expect(pagina).toContain("from './seller-carts/SellerCartTabsBar'");
    expect(pagina).toContain('<SellerCartTabsBar');
    // O docblock da página prometia "Tabs ricas" — este teste amarra promessa e tela.
    expect(pagina).toContain('Tabs ricas');
  });

  it('a barra usa CartTabsRich e navega pela rota do carrinho', () => {
    const barra = ler('src/pages/products/seller-carts/SellerCartTabsBar.tsx');
    expect(barra).toContain("from '@/components/cart/CartTabsRich'");
    expect(barra).toContain('<CartTabsRich');
    expect(barra).toContain('/carrinhos/');
    expect(barra).toContain('navigate(');
  });
});

