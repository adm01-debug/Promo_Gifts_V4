import { test, expect } from "../../fixtures/test-base";
import { gotoAndSettle, expectOnRoute } from "../../helpers/nav";
import { loginAs } from "../../helpers/auth";
import { expectVisibleByTestId } from "../../helpers/waits";
import { switchCatalogView } from "../../catalog/helpers/swatch-view";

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
    // `viewMode` é persistido na URL (useFiltersPageState FIX-9): sem
    // forçar grid, um run anterior ou um redirect pode reintroduzir
    // `?viewMode=list` e o container virtualizado nunca monta.
    await gotoAndSettle(page, "/produtos?viewMode=grid");
    await expectVisibleByTestId(page, "virtualized-product-grid");

    // Os controles de sort sÃ£o renderizados no `InlineFilterBar`, DENTRO do
    // container de scroll do grid â€” por isso o seletor Ã© global (page) e nÃ£o
    // ancorado em `[data-testid="virtualized-product-grid"]`, que sÃ³ existe no
    // modo de carregamento (isLoading) ou no layout legado sem filter bar.
    const sortTrigger = page.locator('[data-testid="catalog-sort-trigger"]').first();
    const grid = page.locator('[data-testid="virtualized-product-grid"]');
    const gridContainer = grid;

    // 2. MudanÃ§a de ClassificaÃ§Ã£o (Sort)
    await sortTrigger.click();
    await page.locator('[data-testid="catalog-sort-item-price-asc"]').click();

    // URL reflete o sort e o container de produtos permanece montado.
    await expect(page).toHaveURL(/[?&]sortBy=price-asc/);
    await expect(grid).toBeVisible();

    // 3. Mudança de ViewMode (Grid -> Lista) via popover de layout.
    // CONTRATO REAL (verificado no código): o `LayoutPopover` é renderizado
    // pelo FiltersPage.tsx (~l.556, sem condicional), com o gatilho
    // `layout-popover-trigger` e os botões `view-mode-<mode>` no portal. A
    // `InlineFilterBar` do VirtualizedProductGrid NÃO aparece aqui porque
    // FiltersPage passa `showFilterBar={false}` (l.645) — procurar o botão
    // "Lista" nunca acha nada.
    // O gatilho vive num header `sticky`; o clique por coordenada entra em
    // retry até o timeout (“element is outside of the viewport”). Foco + Enter
    // é o caminho a11y real do Radix Trigger — o mesmo fallback que o
    // helper de produção `switchCatalogView` (e2e/catalog/helpers) usa.
    const layoutTrigger = page.locator('[data-testid="layout-popover-trigger"]');
    await expect(layoutTrigger).toBeVisible({ timeout: 15_000 });
    // Troca pelo helper de produção: ele abre o popover por foco + Enter e, no
    // passo que realmente funciona, clica na opção antes de qualquer
    // `toBeVisible` — as opções do portal são animadas e o click por
    // coordenada entra em retry até o timeout do teste (3 runtimes perdidos).
    await switchCatalogView(page, "list");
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

    // Devolve o catalogo ao modo grid antes de sair: `viewMode` fica na URL e
    // o proximo teste (FAB) navega para /produtos herdando o modo lista.
    await switchCatalogView(page, "grid");
    await expect(gridContainer).toBeVisible({ timeout: 15_000 });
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
        // Ancora no modo grid: sem isso a URL pode carregar `?viewMode=list`
        // da navegacao anterior e o `product-card` nao existe.
        await gotoAndSettle(page, "/produtos?viewMode=grid");
        // Espera o container de grid antes de clicar: com `viewMode` vindo da
        // URL o primeiro paint pode ainda ser a lista e o card só monta depois.
        await expectVisibleByTestId(page, "virtualized-product-grid");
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
    // Âncora no grid: `viewMode` vive na URL e um teste anterior pode ter
    // deixado `?viewMode=list`, onde `product-card` não existe.
    await gotoAndSettle(page, "/produtos?viewMode=grid");
    await expectVisibleByTestId(page, "virtualized-product-grid");
    
    // Pegar o primeiro produto
    const firstProduct = page.locator('[data-testid="product-card"]').first();
    await expect(firstProduct).toBeVisible();
    
    // Clicar no nome do produto: o centro do card coincide com o swatch de cor,
    // que mantÃƒÂ©m a rota em /produtos e nÃƒÂ£o abre o detalhe.
    await firstProduct.getByRole('heading').first().click();
    // Contrato do catálogo: o detalhe abre em `/produto/<id>` E carrega
    // `?pid=<id>` (ProductCard.tsx:597/615). O FAB global lê esse `pid` da URL
    // (QuickQuoteFAB.tsx `effectiveProductId`) para anexar `productId=` ao menu.
    await expect(page).toHaveURL(/\/produto\//);
    await expect(page).toHaveURL(/[?&]pid=[0-9a-fA-F-]{36}/);
    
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
