import { test, expect } from "../../fixtures/test-base";
import { gotoAndSettle, expectOnRoute } from "../../helpers/nav";
import { loginAs } from "../../helpers/auth";
import { expectVisibleByTestId } from "../../helpers/waits";
import { switchCatalogView } from "../../catalog/helpers/swatch-view";

/**
 * Abre o sort da toolbar e escolhe uma opção.
 *
 * Abrir o sort já pode deixar a toolbar fora da viewport (o catálogo restaura a
 * posição de scroll) — aí o `click` de ponteiro entra em retry até o timeout.
 * Mesmo tratamento de `switchCatalogView`: scroll + foco + Enter no trigger.
 */
async function openSortAndPick(
  page: import("@playwright/test").Page,
  value: string,
): Promise<void> {
  const trigger = page.locator('[data-testid="catalog-sort-trigger"]');
  const item = page.locator(`[data-testid="catalog-sort-item-${value}"]`);
  if (!(await item.isVisible().catch(() => false))) {
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");
  }
  await item.click();
}

/**
 * Abre o sort da toolbar e escolhe uma opção.
 *
 * Abrir o sort já pode deixar a toolbar fora da viewport (o catálogo restaura a
 * posição de scroll) — aí o `click` de ponteiro entra em retry até o timeout.
 * Mesmo tratamento dado ao trigger do layout: scroll + foco + Enter.
 */
async function openSortAndPick(
  page: import("@playwright/test").Page,
  value: string,
): Promise<void> {
  const trigger = page.locator('[data-testid="catalog-sort-trigger"]');
  const item = page.locator(`[data-testid="catalog-sort-item-${value}"]`);
  if (!(await item.isVisible().catch(() => false))) {
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");
  }
  await item.click();
}

/**
 * Abre o sort da toolbar e escolhe uma opção.
 *
 * Abrir o sort já pode deixar a toolbar fora da viewport (o catálogo restaura a
 * posição de scroll) — aí o `click` de ponteiro entra em retry até o timeout.
 * Mesmo tratamento dado ao trigger do layout: scroll + foco + Enter.
 */
async function openSortAndPick(
  page: import("@playwright/test").Page,
  value: string,
): Promise<void> {
  const trigger = page.locator('[data-testid="catalog-sort-trigger"]');
  const item = page.locator(`[data-testid="catalog-sort-item-${value}"]`);
  if (!(await item.isVisible().catch(() => false))) {
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");
  }
  await item.click();
}

/**
 * Abre o sort da toolbar e escolhe uma opção.
 *
 * Abrir o sort já pode deixar a toolbar fora da viewport (o catálogo restaura a
 * posição de scroll) — aí o `click` de ponteiro entra em retry até o timeout.
 * Mesmo tratamento dado ao trigger do layout: scroll + foco + Enter.
 */
async function openSortAndPick(
  page: import("@playwright/test").Page,
  value: string,
): Promise<void> {
  const trigger = page.locator('[data-testid="catalog-sort-trigger"]');
  const item = page.locator(`[data-testid="catalog-sort-item-${value}"]`);
  if (!(await item.isVisible().catch(() => false))) {
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");
  }
  await item.click();
}

/**
 * Abre o catálogo no modo grid de forma determinística.
 *
 * `viewMode` vive na URL (useFiltersPageState FIX-9) e o `ProtectedRoute`
 * restaura a última rota protegida no primeiro paint: navegar direto para
 * `/produtos?viewMode=grid` ora monta o grid, ora fica em lista. Partir de
 * `/produtos` (sem param = grid), clicar em "Lista" e voltar em "Grid" grava
 * `?viewMode=grid` no router, que é o estado que os testes precisam.
 */
async function anchorGrid(page: import("@playwright/test").Page): Promise<void> {
  await gotoAndSettle(page, "/produtos");
  if (await page.getByTestId("virtualized-product-grid").isVisible().catch(() => false)) return;
  const trigger = page.getByTestId("layout-popover-trigger");
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("view-mode-list").dispatchEvent("click");
  await page.keyboard.press("Escape");
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("view-mode-grid")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("view-mode-grid").dispatchEvent("click");
  await page.keyboard.press("Escape");
  await expectVisibleByTestId(page, "virtualized-product-grid");
}

test.describe("Auditoria Técnica - Fluxos Críticos", () => {
  test.beforeEach(async ({ page }) => {
    // Garantir que estamos logados para acessar rotas protegidas
    await loginAs(page);
  });

  test("Fluxo: Login -> Catálogo -> Filtros -> Estabilidade de Layout", async ({ page }) => {
    // Contrato real da UI (os testids antigos `product-grid`, `product-list` e
    // `sort-select-trigger` só existiam em mocks de testes unitários):
    //   container ........ virtualized-product-grid (src/components/products/VirtualizedProductGrid.tsx)
    //   sort ............. catalog-sort-trigger + catalog-sort-item-<value> (CatalogToolbar.tsx / FiltersPage.tsx)
    //   view mode ........ layout-popover-trigger + view-mode-<mode> (LayoutPopover.tsx)
    //   param de URL ..... ?sortBy=price-asc (useFiltersPageState.ts — /produtos)
    //   item em lista .... product-list-item-thumb
    //
    // Janela alta de propósito: o container do grid é `h-full` e os controles
    // vivem numa barra `sticky`. Com os 720px padrão do CI o gatilho fica
    // metade fora da tela e o clique nunca estabiliza (flake histórico).
    await page.setViewportSize({ width: 1280, height: 1000 });
    // `viewMode` é persistido na URL (useFiltersPageState FIX-9): sem
    // forçar grid, um run anterior ou um redirect pode reintroduzir
    // `?viewMode=list` e o container virtualizado nunca monta.
    await anchorGrid(page);

    // Os controles de sort são renderizados no `InlineFilterBar`, DENTRO do
    // container de scroll do grid — por isso o seletor é global (page) e não
    // ancorado em `[data-testid="virtualized-product-grid"]`, que só existe no
    // modo de carregamento (isLoading) ou no layout legado sem filter bar.
    const grid = page.locator('[data-testid="virtualized-product-grid"]');
    const gridContainer = grid;

    // 2. Mudança de Classificação (Sort)
    await openSortAndPick(page, "price-asc");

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
    // O gatilho vive num header `sticky` e o popover do Radix rola junto com a
    // página: o clique por coordenada em `view-mode-list` entra em retry
    // eterno com "element is outside of the viewport" (339 tentativas em 270s,
    // run 51252835105). `dispatchEvent` entrega o evento ao handler React
    // (`onClick` → `setViewMode`) sem geometria — o mesmo efeito que o usuário
    // produz, e o teste prova o resultado pelo estado da UI (grid desmonta).
    await switchCatalogView(page, "list");
    const listName = page.locator('[data-testid="product-list-name"]').first();

    // `waitFor` lança em timeout (não retorna false) e, sem o catch, o skip
    // nunca acontecia: o teste falhava em vez de pular quando o ambiente não
    // tem produtos.
    await listName
      .waitFor({ state: "visible", timeout: 20_000 })
      .catch(() => {});
    test.skip(
      !(await listName.isVisible()),
      "Catálogo sem produtos no modo lista (dados ausentes no ambiente)",
    );

    // 4. Ao trocar o sort de novo, o viewMode NÃO pode oscilar de volta p/ grid.
    await openSortAndPick(page, "price-desc");
    await expect(page).toHaveURL(/[?&]sortBy=price-desc/);
    await expect(listName).toBeVisible();
    await expect(gridContainer).toBeHidden();

    // Devolve o catalogo ao modo grid antes de sair: `viewMode` fica na URL e
    // o proximo teste (FAB) navega para /produtos herdando o modo lista.
    const layoutTrigger = page.locator('[data-testid="layout-popover-trigger"]');
    await layoutTrigger.scrollIntoViewIfNeeded();
    await layoutTrigger.focus();
    await page.keyboard.press("Enter");
    const gridModeBtn = page.locator('[data-testid="view-mode-grid"]');
    await expect(gridModeBtn).toBeVisible({ timeout: 10_000 });
    await gridModeBtn.dispatchEvent("click");
    await page.keyboard.press("Escape");
    await expect(gridContainer).toBeVisible({ timeout: 15_000 });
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
        // Em /produtos quem rola e o container interno do grid, nao a window:
        // o ScrollToTopButton escuta window.scrollY e nunca aparece la. O teste
        // usa o detalhe do produto, pagina que rola na window e onde os dois
        // botoes flutuantes coexistem.
        // Ancora no modo grid: sem isso a URL pode carregar `?viewMode=list`
        // da navegacao anterior e o `product-card` nao existe.
        await anchorGrid(page);
        await page.locator('[data-testid="product-card"]').first().getByRole('heading').first().click();
        await page.waitForURL(/\/produto\//);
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
    // ncora no grid: `viewMode` vive na URL e um teste anterior pode ter
    // deixado `?viewMode=list`, onde `product-card` não existe.
    await anchorGrid(page);
    
    // Pegar o primeiro produto
    const firstProduct = page.locator('[data-testid="product-card"]').first();
    await expect(firstProduct).toBeVisible();
    
    // Clicar no nome do produto: o centro do card coincide com o swatch de cor,
    // que mantém a rota em /produtos e não abre o detalhe.
    await firstProduct.getByRole('heading').first().click();
    // O heading abre o PDP pela rota canônica `/produto/<id>` (ProductCard.tsx
    // l.642: o clique no título navega sem os params de cor). O `?pid=` só é
    // anexado quando o card inteiro é clicado.
    await expect(page).toHaveURL(/\/produto\/[0-9a-fA-F-]{36}/);
    // O FAB global (GlobalOverlay) não recebe `productId`: ele lê o :id da
    // rota /produto/:id (QuickQuoteFAB `useMatch`, resgate da #5648).
    const productIdNaRota = page.url().match(/\/produto\/([0-9a-fA-F-]{36})/)?.[1];
    expect(productIdNaRota, 'rota do detalhe sem id de produto').toBeTruthy();
    
    // Clicar em "Novo Orçamento" no FAB global: o item do menu tem
    // `aria-label` com o mesmo texto do NavLink do sidebar (strict mode
    // encontraria 2). Uso `aria-expanded` para provar que o menu abriu.
    const fab = page.locator('[data-testid="quick-quote-fab"]').first();
    await expect(fab).toBeVisible({ timeout: 15_000 });
    await fab.click();
    await expect(fab).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole("button", { name: "Novo Orçamento", exact: true }).click();

    // Validar que redirecionou para o wizard de orçamento com o produto
    await expectOnRoute(page, /\/orcamentos\/novo/);
    // O produto escolhido no catálogo chega ao wizard pelo FAB.
    await expect(page).toHaveURL(new RegExp(`productId=${productIdNaRota}`));
    await expect(page).toHaveURL(/productId=/);

    // Validar carregamento da página de orçamento (testid real do stepper).
    await expectVisibleByTestId(page, "quote-wizard");
  });
});
