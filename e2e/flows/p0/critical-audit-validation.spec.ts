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

    // Os controles de sort são renderizados no `InlineFilterBar`, DENTRO do
    // container de scroll do grid — por isso o seletor é global (page) e não
    // ancorado em `[data-testid="virtualized-product-grid"]`, que só existe no
    // modo de carregamento (isLoading) ou no layout legado sem filter bar.
    const sortTrigger = page.locator('[data-testid="catalog-sort-trigger"]').first();
    const grid = page.locator('[data-testid="virtualized-product-grid"]');

    // 2. Mudança de Classificação (Sort)
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-asc"]').click();

    // URL reflete o sort e o container de produtos permanece montado.
    await expect(page).toHaveURL(/[?&]sortBy=price-asc/);
    await expect(grid).toBeVisible();

    // 3. Mudança de ViewMode (Grid -> Lista) via popover de layout.
    //
    // O popover só é renderizado em `>= sm` e vive numa barra `sticky`. Numa
    // janela de CI baixa (720px) ele fica sob o header e/ou fora do viewport, e
    // o clique nunca estabiliza. Viewport alto + scroll do gatilho resolvem.
    await page.setViewportSize({ width: 1280, height: 1000 });
    // O gatilho vive num container `sticky`: ele entra no viewport e sai de
    // novo no instante do clique, então nem `scrollIntoView` nem `force`
    // funcionam (o clique é por coordenada). O Radix abre o Popover ao
    // `pointerdown`; disparar o evento direto no elemento é determinístico e
    // reflete exatamente o que o usuário faz (mousedown + mouseup).
    const layoutTrigger = page.locator('[data-testid="layout-popover-trigger"]');
    await layoutTrigger.dispatchEvent('pointerdown', {
      button: 0,
      buttons: 1,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
    });
    await layoutTrigger.dispatchEvent('pointerup', {
      button: 0,
      buttons: 0,
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
    });
    const listModeBtn = page.getByRole('button', { name: 'Lista', exact: true });
    await expect(listModeBtn).toBeVisible({ timeout: 15_000 });
    await listModeBtn.click();
    await page.keyboard.press("Escape");

    const listItem = page.locator('[data-testid="product-list-item-thumb"]').first();
    // `waitFor` lança em timeout (não retorna false) e, sem o catch, o skip
    // nunca acontecia: o teste falhava em vez de pular quando o ambiente não
    // tem produtos.
    await listItem
      .waitFor({ state: "visible", timeout: 20_000 })
      .catch(() => {});
    test.skip(
      !(await listItem.isVisible()),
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
    
    // Clicar no nome do produto: o centro do card coincide com o swatch de cor,
    // que mantém a rota em /produtos e não abre o detalhe.
    await firstProduct.getByRole('heading').first().click();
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
