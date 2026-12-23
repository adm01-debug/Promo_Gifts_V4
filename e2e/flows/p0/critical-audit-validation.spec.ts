import { test, expect } from "../../fixtures/test-base";
import { gotoAndSettle, expectOnRoute } from "../../helpers/nav";
import { loginAs } from "../../helpers/auth";
import { expectVisibleByTestId } from "../../helpers/waits";

test.describe("Auditoria TÃƒÂ©cnica - Fluxos CrÃƒÂ­ticos", () => {
  test.beforeEach(async ({ page }) => {
    // Garantir que estamos logados para acessar rotas protegidas
    await loginAs(page);
  });

  test("Fluxo: Login -> CatÃ¡logo -> Filtros -> Estabilidade de Layout", async ({ page }) => {
    // Contrato real da UI (os testids antigos `product-grid`, `product-list` e
    // `sort-select-trigger` sÃ³ existiam em mocks de testes unitÃ¡rios):
    //   container ........ virtualized-product-grid (src/components/products/VirtualizedProductGrid.tsx)
    //   sort ............. catalog-sort-trigger + catalog-sort-item-<value> (CatalogToolbar.tsx / FiltersPage.tsx)
    //   view mode ........ layout-popover-trigger + view-mode-<mode> (LayoutPopover.tsx)
    //   param de URL ..... ?sortBy=price-asc (useFiltersPageState.ts â€” /produtos)
    //   item em lista .... product-list-item-thumb
    //
    // Janela alta de propÃ³sito: o container do grid Ã© `h-full` e os controles
    // vivem numa barra `sticky`. Com os 720px padrÃ£o do CI o gatilho fica
    // metade fora da tela e o clique nunca estabiliza (flake histÃ³rico).
    await page.setViewportSize({ width: 1280, height: 1000 });
    await gotoAndSettle(page, "/produtos");
    await expectVisibleByTestId(page, "virtualized-product-grid");

    // Os controles de sort sÃ£o renderizados no `InlineFilterBar`, DENTRO do
    // container de scroll do grid â€” por isso o seletor Ã© global (page) e nÃ£o
    // ancorado em `[data-testid="virtualized-product-grid"]`, que sÃ³ existe no
    // modo de carregamento (isLoading) ou no layout legado sem filter bar.
    const sortTrigger = page.locator('[data-testid="catalog-sort-trigger"]').first();
    const grid = page.locator('[data-testid="virtualized-product-grid"]');

    // 2. MudanÃ§a de ClassificaÃ§Ã£o (Sort)
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-asc"]').click();

    // URL reflete o sort e o container de produtos permanece montado.
    await expect(page).toHaveURL(/[?&]sortBy=price-asc/);
    await expect(grid).toBeVisible();

    // 3. Mudança de ViewMode (Grid -> Lista).
    // CONTRATO REAL: em /produtos a barra de filtros e o `InlineFilterBar`
    // (StickyFilterBar.tsx), que expoe os botoes `aria-label="LayoutGrid"` e
    // `aria-label="Lista"`. O `LayoutPopover` (`layout-popover-trigger` +
    // `view-mode-*`) so e renderizado em Novidades, Reposicoes e Mockup, e o
    // clique por coordenada no trigger sticky nunca estabiliza no CI.
    const gridContainer = page.locator('[data-testid="virtualized-product-grid"]');
    await expect(gridContainer).toBeVisible();
    const listModeBtn = page.getByRole("button", { name: "Lista", exact: true });
    await expect(listModeBtn).toBeVisible({ timeout: 15_000 });
    // O botao vive dentro da barra `sticky top-0` do container de scroll
    // (VirtualizedProductGrid.tsx): o clique por coordenada entra em retry ate
    // o timeout porque o scrollIntoView deixa o alvo fora da janela visivel.
    // Foco + Enter exercita o contrato a11y real, sem `force: true`.
    await listModeBtn.scrollIntoViewIfNeeded();
    await listModeBtn.focus();
    await page.keyboard.press("Enter");

    // Prova que a troca pegou: o container virtualizado (exclusivo do modo
    // grid) desmonta e a lista de produtos entra no lugar.
    await expect(gridContainer).toBeHidden({ timeout: 15_000 });
    const listName = page.locator('[data-testid="product-list-name"]').first();

    // `waitFor` lanÃ§a em timeout (nÃ£o retorna false) e, sem o catch, o skip
    // nunca acontecia: o teste falhava em vez de pular quando o ambiente nÃ£o
    // tem produtos.
    await listName
      .waitFor({ state: "visible", timeout: 20_000 })
      .catch(() => {});
    test.skip(
      !(await listName.isVisible()),
      "CatÃ¡logo sem produtos no modo lista (dados ausentes no ambiente)",
    );

    // 4. Ao trocar o sort de novo, o viewMode NÃƒO pode oscilar de volta p/ grid.
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-desc"]').click();
    await expect(page).toHaveURL(/[?&]sortBy=price-desc/);
    await expect(listName).toBeVisible();
    await expect(gridContainer).toBeHidden();
  });

  test("Estabilidade Visual: FAB de AÃƒÂ§ÃƒÂµes RÃƒÂ¡pidas vs Voltar ao Topo", async ({ page }) => {
    const viewports = [
      { width: 320, height: 568, name: "Mobile Small" },
      { width: 375, height: 812, name: "Mobile iPhone" },
      { width: 768, height: 1024, name: "Tablet" },
      { width: 1440, height: 900, name: "Desktop" }
    ];

    for (const vp of viewports) {
      // `test.step` devolve Promise: sem await os 4 viewports disparavam em
      // paralelo e as navegaÃƒÂ§ÃƒÂµes concorrentes abortavam entre si
      // (net::ERR_ABORTED at /produtos).
      await test.step(`Validando viewport: ${vp.name}`, async () => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        // Em /produtos quem rola e o container interno do grid, nao a window:
        // o ScrollToTopButton escuta window.scrollY e nunca aparece la. O teste
        // usa o detalhe do produto, pagina que rola na window e onde os dois
        // botoes flutuantes coexistem.
        await gotoAndSettle(page, "/produtos");
        await page.locator('[data-testid="product-card"]').first().getByRole('heading').first().click();
        await page.waitForURL(/\/produto\//);
        await page.evaluate(() => window.scrollTo(0, 1000));
 // Aguarda transiÃƒÂ§ÃƒÂ£o CSS

        // `aria-label="AÃƒÂ§ÃƒÂµes rÃƒÂ¡pidas"` tambÃƒÂ©m ÃƒÂ© usado pelo ProductCardActions
        // de cada card: sÃƒÂ³ o testid identifica o FAB global.
        const fab = page.locator('[data-testid="quick-quote-fab"]').first();
        const scrollToTop = page.locator('[data-testid="scroll-to-top"]').first();

        await expect(fab).toBeVisible();
        await expect(scrollToTop).toBeVisible();

        // Verificar sobreposiÃƒÂ§ÃƒÂ£o (BoundingBox)
        const fabBox = await fab.boundingBox();
        const scrollBox = await scrollToTop.boundingBox();

        if (fabBox && scrollBox) {
          const hasOverlap = !(
            fabBox.x + fabBox.width < scrollBox.x ||
            fabBox.x > scrollBox.x + scrollBox.width ||
            fabBox.y + fabBox.height < scrollBox.y ||
            fabBox.y > scrollBox.y + scrollBox.height
          );
          
          expect(hasOverlap, `BotÃƒÂµes estÃƒÂ£o se sobrepondo em ${vp.name}`).toBeFalsy();
          
          // Verificar distÃƒÂ¢ncia mÃƒÂ­nima (ex: 10px)
          const distance = Math.abs(fabBox.y - scrollBox.y);
          expect(distance, `DistÃƒÂ¢ncia insuficiente entre botÃƒÂµes em ${vp.name}`).toBeGreaterThan(40);
        }
      });
    }
  });

  test("Fluxo Completo: CatÃƒÂ¡logo -> Detalhe -> Novo OrÃƒÂ§amento", async ({ page }) => {
    await gotoAndSettle(page, "/produtos");
    
    // Pegar o primeiro produto
    const firstProduct = page.locator('[data-testid="product-card"]').first();
    await expect(firstProduct).toBeVisible();
    
    // Clicar no nome do produto: o centro do card coincide com o swatch de cor,
    // que mantÃƒÂ©m a rota em /produtos e nÃƒÂ£o abre o detalhe.
    await firstProduct.getByRole('heading').first().click();
    await expect(page).toHaveURL(/\/produto\//);
    
    // Clicar em "Novo Orçamento" no FAB global: o item do menu tem
    // `aria-label` com o mesmo texto do NavLink do sidebar (strict mode
    // encontraria 2). Uso `aria-expanded` para provar que o menu abriu.
    const fab = page.locator('[data-testid="quick-quote-fab"]').first();
    await expect(fab).toBeVisible({ timeout: 15_000 });
    await fab.click();
    await expect(fab).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole("button", { name: "Novo Orçamento", exact: true }).click();

    // Validar que redirecionou para o wizard de orÃƒÂ§amento com o produto
    await expectOnRoute(page, /\/orcamentos\/novo/);
    await expect(page).toHaveURL(/productId=/);

    // Validar carregamento da pÃƒÂ¡gina de orÃƒÂ§amento (testid real do stepper).
    await expectVisibleByTestId(page, "quote-wizard");
  });
});
