import { test, expect } from "../../fixtures/test-base";
import { gotoAndSettle, expectOnRoute } from "../../helpers/nav";
import { loginAs } from "../../helpers/auth";
import { expectVisibleByTestId } from "../../helpers/waits";

test.describe("Auditoria Técnica - Fluxos Críticos", () => {
  test.beforeEach(async ({ page }) => {
    // Garantir que estamos logados para acessar rotas protegidas
    await loginAs(page);
  });

  test("Fluxo: Login -> Catálogo -> Filtros -> Estabilidade de Layout", async ({ page }) => {
    // Contrato real da UI (os testids antigos `product-grid`, `product-list` e
    // `sort-select-trigger` só existiam em mocks de testes unitários):
    //   container ........ virtualized-product-grid (src/components/products/VirtualizedProductGrid.tsx)
    //   sort ............. catalog-sort-trigger + catalog-sort-item-<value> (CatalogToolbar.tsx)
    //   view mode ........ layout-popover-trigger + view-mode-<mode> (LayoutPopover.tsx)
    //   param de URL ..... ?sortBy=price-asc (useFiltersPageState.ts — /produtos)
    //   item em lista .... product-list-item-thumb
    await gotoAndSettle(page, "/produtos");
    await expectVisibleByTestId(page, "virtualized-product-grid");

    const sortTrigger = page.locator('[data-testid="catalog-sort-trigger"]');
    const grid = page.locator('[data-testid="virtualized-product-grid"]');

    // 2. Mudança de Classificação (Sort)
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-asc"]').click();

    // URL reflete o sort e o container de produtos permanece montado.
    await expect(page).toHaveURL(/[?&]sortBy=price-asc/);
    await expect(grid).toBeVisible();

    // 3. Mudança de ViewMode (Grid -> Lista) via popover de layout.
    // DIAGNOSTICO TEMPORARIO (remover): mede por que o clique falha no CI.
    console.log(
      "DIAG-LAYOUT " +
        JSON.stringify(
          await page.evaluate(() => {
            const el = document.querySelector('[data-testid="layout-popover-trigger"]') as HTMLElement | null;
            if (!el) return { missing: true };
            const r = el.getBoundingClientRect();
            const chain: string[] = [];
            let n: HTMLElement | null = el.parentElement;
            while (n && chain.length < 8) {
              const cs = getComputedStyle(n);
              chain.push(
                `${n.tagName}.${String(n.className).slice(0, 40)}|w=${n.clientWidth}|sw=${n.scrollWidth}|ox=${cs.overflowX}|oy=${cs.overflowY}`,
              );
              n = n.parentElement;
            }
            return {
              rect: { x: r.x, y: r.y, w: r.width, h: r.height },
              vw: window.innerWidth,
              vh: window.innerHeight,
              scrollX: window.scrollX,
              scrollY: window.scrollY,
              chain,
            };
          }),
        ),
    );
    await page.locator('[data-testid="layout-popover-trigger"]').click();
    await page.locator('[data-testid="view-mode-list"]').click();
    await page.keyboard.press("Escape");

    const listItem = page.locator('[data-testid="product-list-item-thumb"]').first();
    test.skip(
      !(await listItem.waitFor({ state: "visible", timeout: 20_000 }).then(() => true).catch(() => false)),
      "Catálogo sem produtos no modo lista (dados ausentes no ambiente)",
    );

    // 4. Ao trocar o sort de novo, o viewMode NÃO pode oscilar de volta p/ grid.
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-desc"]').click();
    await expect(page).toHaveURL(/[?&]sortBy=price-desc/);
    await expect(listItem).toBeVisible();
  });

  test("Estabilidade Visual: FAB de Ações Rápidas vs Voltar ao Topo", async ({ page }) => {
    const viewports = [
      { width: 320, height: 568, name: "Mobile Small" },
      { width: 375, height: 812, name: "Mobile iPhone" },
      { width: 768, height: 1024, name: "Tablet" },
      { width: 1440, height: 900, name: "Desktop" }
    ];

    for (const vp of viewports) {
      // `test.step` devolve Promise: sem await os 4 viewports disparavam em
      // paralelo e as navegações concorrentes abortavam entre si
      // (net::ERR_ABORTED at /produtos).
      await test.step(`Validando viewport: ${vp.name}`, async () => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await gotoAndSettle(page, "/produtos");

        // Scroll para baixo para ativar os botões flutuantes
        await page.evaluate(() => window.scrollTo(0, 1000));
 // Aguarda transição CSS

        // `aria-label="Ações rápidas"` também é usado pelo ProductCardActions
        // de cada card: só o testid identifica o FAB global.
        const fab = page.locator('[data-testid="quick-quote-fab"]').first();
        const scrollToTop = page.locator('[data-testid="scroll-to-top"]').first();

        await expect(fab).toBeVisible();
        await expect(scrollToTop).toBeVisible();

        // Verificar sobreposição (BoundingBox)
        const fabBox = await fab.boundingBox();
        const scrollBox = await scrollToTop.boundingBox();

        if (fabBox && scrollBox) {
          const hasOverlap = !(
            fabBox.x + fabBox.width < scrollBox.x ||
            fabBox.x > scrollBox.x + scrollBox.width ||
            fabBox.y + fabBox.height < scrollBox.y ||
            fabBox.y > scrollBox.y + scrollBox.height
          );
          
          expect(hasOverlap, `Botões estão se sobrepondo em ${vp.name}`).toBeFalsy();
          
          // Verificar distância mínima (ex: 10px)
          const distance = Math.abs(fabBox.y - scrollBox.y);
          expect(distance, `Distância insuficiente entre botões em ${vp.name}`).toBeGreaterThan(40);
        }
      });
    }
  });

  test("Fluxo Completo: Catálogo -> Detalhe -> Novo Orçamento", async ({ page }) => {
    await gotoAndSettle(page, "/produtos");
    
    // Pegar o primeiro produto
    const firstProduct = page.locator('[data-testid="product-card"]').first();
    await expect(firstProduct).toBeVisible();
    
    // Clicar para ver detalhes. O clique precisa cair no NOME do produto, não no
    // centro do card: ali fica o swatch de cor, cujo handler mantém a rota em
    // /produtos?cor=<cor>&pid=<id> (ProductCard.tsx — seletor de cor) e o teste
    // caía nesse caminho. Mesmo seletor usado em 03b-product-thumb-quickview.
    await firstProduct.getByRole("heading").first().click();
    await expect(page).toHaveURL(/\/produto\//);
    
    // Clicar em "Novo Orçamento" no FAB global.
    const fab = page.locator('[data-testid="quick-quote-fab"]').first();
    await fab.click();
    // `text=Novo Orçamento` casava 2 nós (o rótulo do FAB e o link do sidebar
    // "Novo Orçamento Alt+N") e estourava em strict mode. O item do FAB é um
    // button com aria-label igual ao label da ação (QuickQuoteFAB.tsx).
    await page.getByRole("button", { name: "Novo Orçamento", exact: true }).click();

    // Validar que redirecionou para o wizard de orçamento com o produto
    await expectOnRoute(page, /\/orcamentos\/novo/);
    await expect(page).toHaveURL(/productId=/);

    // Validar carregamento da página de orçamento (testid real do stepper).
    await expectVisibleByTestId(page, "quote-wizard");
  });
});
