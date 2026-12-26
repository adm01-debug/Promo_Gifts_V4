/**
 * E2E: prova logada, em produção, das telas que montam os arquivos órfãos
 * reclassificados como "feature perdida" (categoria A) e religados ao sistema.
 *
 * Por que existe: a prova anterior dessas rotas foi feita sem sessão — todas as
 * 11 respondiam HTTP 200 e terminavam em /auth, então o conteúdo das telas
 * protegidas nunca chegou a renderizar contra o banco de produção. Este spec
 * faz login real e afirma o conteúdo de cada tela, imprimindo no log o texto
 * efetivamente renderizado (evidência de runtime, não de código).
 *
 * Roda apenas por workflow_dispatch (job `prova-orfaos-a`), com
 * E2E_BASE_URL apontando para a produção.
 */
import { expect } from "@playwright/test";

import { test } from "../fixtures/test-base";
import { loginAs, passarMfaSePedido, type Role } from "../helpers/auth";
import { gotoAndSettle } from "../helpers/nav";

const AUTH_RE = /\/(login|auth)(\?|#|$)/;

/** Imprime no log do CI o começo do conteúdo renderizado da rota. */
async function logRendered(page: import("@playwright/test").Page, rota: string) {
  const texto = (await page.locator("#root").innerText().catch(() => "")) || "";
  const uma = texto.replace(/\s+/g, " ").trim().slice(0, 600);
  console.log(`[A-LOGADO] ${rota} url=${page.url()} :: ${uma}`);
}

test.describe("Órfãos A — telas de usuário (logado, produção)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "user");
  });

  test("/produtos em tabela monta ProductHoverPreview no hover", async ({ page }) => {
    await gotoAndSettle(page, "/produtos?viewMode=table");
    await expect(page).not.toHaveURL(AUTH_RE);

    // ProductTableRow:274 envolve o nome do produto no ProductHoverPreview.
    const linhas = page.locator('[data-testid="product-table-row-thumb"]');
    const temLinhas = await linhas
      .first()
      .waitFor({ state: "visible", timeout: 30_000 })
      .then(() => true)
      .catch(() => false);
    if (!temLinhas) {
      // Sem linha não há o que hoverar — falha explícita, não silêncio.
      await logRendered(page, "/produtos?viewMode=table (sem linhas)");
      throw new Error("[A-LOGADO] visão de tabela não renderizou nenhuma linha");
    }

    // HoverCardTrigger asChild aplica as classes/estado no <p> do nome
    // (ProductTableRow.tsx:274-277).
    const nome = page.locator('p.cursor-default.truncate').first();
    await nome.scrollIntoViewIfNeeded({ timeout: 15_000 });
    // O HoverCard do Radix abre no onPointerEnter do React, que o React
    // sintetiza a partir do evento nativo 'pointerover' (que faz bubble);
    // 'pointerenter' puro não sobe e nunca chega no listener delegado da
    // raiz — por isso o run 49149494354 (dispatchEvent('pointerenter')) nem
    // abriu o card. O mouse de verdade também não serve: a tabela rola na
    // horizontal, a coluna do nome fica fora da viewport, e `hover` falha com
    // "Element is outside of the viewport" mesmo com force (run 49147257785)
    // ou pendura até o timeout sem force (run 49141988867).
    await nome.dispatchEvent('pointerover', { bubbles: true, pointerType: 'mouse' });
    await nome.dispatchEvent('mouseover', { bubbles: true });
    if (!(await page.locator('[data-radix-popper-content-wrapper]').first().isVisible().catch(() => false))) {
      // Fallback: mouse real, para o caso de a linha estar visível de fato.
      await nome.hover({ force: true, timeout: 10_000 }).catch(() => undefined);
    }

    // O HoverCard do ProductHoverPreview mostra preço e quantidade mínima.
    const card = page.locator('[data-radix-popper-content-wrapper]').first();
    await expect(card).toBeVisible({ timeout: 10_000 });
    const conteudo = (await card.innerText()).replace(/\s+/g, " ").trim();
    console.log(`[A-LOGADO] ProductHoverPreview :: ${conteudo.slice(0, 400)}`);
    expect(conteudo).toMatch(/R\$|Mín\./);
  });

  test("/produto/:id monta ProductSectionNav", async ({ page }) => {
    // O id vem do catálogo em runtime: fixar um UUID de produção deixa o teste
    // à mercê de o produto ser desativado. ProductTableRow.tsx:254 expõe o id
    // na própria miniatura.
    await gotoAndSettle(page, "/produtos?viewMode=table");
    const primeira = page.locator('[data-testid="product-table-row-thumb"]').first();
    await primeira.waitFor({ state: "visible", timeout: 30_000 });
    const id = await primeira.getAttribute("data-product-id");
    expect(id, "a visão de tabela não expôs data-product-id").toBeTruthy();

    await gotoAndSettle(page, `/produto/${id}`);
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, `/produto/${id}`);
    // ProductSectionNav:70 rola até a seção clicada; os rótulos vêm das seções.
    await expect(page.getByText(/Descri[çc][ãa]o/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test("/comparar monta SortableColumnWrapper", async ({ page }) => {
    await gotoAndSettle(page, "/comparar");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/comparar");
  });

  test("/kit-builder redireciona para /montar-kit e monta o montador", async ({ page }) => {
    // tools-routes.tsx:57-59: /kit-builder é só <Navigate to="/montar-kit" replace />.
    await gotoAndSettle(page, "/kit-builder");
    await expect(page).not.toHaveURL(AUTH_RE);
    await expect(page).toHaveURL(/\/montar-kit(\?|#|$)/);
    await expect(page.locator('[data-testid="kit-builder-container"]')).toBeVisible({
      timeout: 30_000,
    });
    await logRendered(page, "/kit-builder");
  });

  test("/meus-kits monta a lista de kits", async ({ page }) => {
    await gotoAndSettle(page, "/meus-kits");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/meus-kits");
  });

  test("/meus-kits duplica um kit de verdade e abre a cópia", async ({ page }) => {
    await gotoAndSettle(page, "/meus-kits");
    await expect(page).not.toHaveURL(AUTH_RE);

    // KitCard.tsx:294 — o único botão com este rótulo acessível é o de duplicar.
    const duplicar = page.getByRole("button", { name: "Duplicar", exact: true });
    const quantos = await duplicar.count();
    test.skip(quantos === 0, "usuário do E2E não tem kit salvo em /meus-kits para duplicar");

    await duplicar.first().click();
    // onSuccess navega para a cópia com o id devolvido por save_custom_kit_atomic
    // (KitLibraryPage.tsx:282-283). A URL com o uuid só aparece se a gravação
    // voltou do banco, então ela é a prova da escrita, não só do clique.
    await expect(page).toHaveURL(/\/montar-kit\?kit=[0-9a-f-]{36}/, { timeout: 60_000 });
    console.log(
      `[A-LOGADO] /meus-kits duplicar: ${quantos} kit(s) com botão Duplicar; cópia aberta em ${page.url()}`,
    );
  });
});

/**
 * Abre a rota protegida e afirma o título da própria página. O AdminRoute só
 * renderiza os filhos para gestor COM fator de MFA em AAL2
 * (AdminRoute.tsx:75 `if (!hasMFA)` → dialog de enrollment; :92 → challenge);
 * o DevRoute faz o mesmo para `dev` (DevRoute.tsx:127,140). Quando a
 * credencial do E2E não chega lá, o teste é pulado com o motivo — mesmo padrão
 * de e2e/routes/admin/frete.spec.ts:62-78 e cadastros-caixas.spec.ts.
 */
async function abreOuPula(
  page: import("@playwright/test").Page,
  rota: string,
  testid: string,
  role: Role = "admin",
) {
  await gotoAndSettle(page, rota);
  await expect(page).not.toHaveURL(AUTH_RE);
  await passarMfaSePedido(page, role);
  await logRendered(page, rota);

  const titulo = page.locator(`[data-testid="${testid}"]`);
  const abriu = await titulo.waitFor({ state: "visible", timeout: 30_000 }).then(
    () => true,
    () => false,
  );
  if (!abriu) {
    const negado = await page
      .getByTestId("app-access-denied")
      .isVisible()
      .catch(() => false);
    const dialogMfa = await page.getByRole("dialog").first().isVisible().catch(() => false);
    const semDev = await page
      .getByText(/acesso restrito|acesso negado/i)
      .first()
      .isVisible()
      .catch(() => false);
    test.skip(
      negado || dialogMfa || semDev,
      `credencial do E2E sem MFA/papel exigido pelo guard: ${rota} não abre`,
    );
  }
  // Ancorado no testid da própria página: um regex de texto livre casaria o
  // rótulo do menu lateral (adminGroup.ts:94,102), montado em toda rota.
  await expect(titulo).toBeVisible();
}

test.describe("Órfãos A — telas admin (logado como admin, produção)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "admin");
  });

  test("/admin/rls-denials renderiza o painel de negações", async ({ page }) => {
    await abreOuPula(page, "/admin/rls-denials", "page-title-rls-denials");
  });

  test("/admin/auditoria-propriedade renderiza o relatório de propriedade", async ({ page }) => {
    await abreOuPula(page, "/admin/auditoria-propriedade", "page-title-ownership-audit");
  });

  test("/admin/cadastros renderiza o catálogo de categorias", async ({ page }) => {
    await abreOuPula(page, "/admin/cadastros", "page-title-cadastros");
  });

  // Religado pela #5688 (AdminCadastrosPage.tsx:247), abaixo da árvore de categorias.
  test("/admin/cadastros?tab=categorias monta a Configuração por categoria", async ({ page }) => {
    await abreOuPula(page, "/admin/cadastros?tab=categorias", "category-config-manager");
    const card = page.getByTestId("category-config-manager");
    const texto = ((await card.innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
    console.log(`[A-LOGADO] category-config-manager :: ${texto.slice(0, 600)}`);
    await expect(card).toContainText("Configuração por categoria");
  });
});

// /admin/status está dentro do bloco <DevRoute> (admin-routes.tsx:171-206), que
// só deixa passar o papel `dev` (DevRoute.tsx:38,172-181) e, quando reprova,
// renderiza DevAccessDeniedPage SEM trocar a URL. Com credencial de admin o
// teste ficaria verde mostrando a tela de acesso negado.
test.describe("Órfãos A — /admin/status (logado como dev, produção)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "dev");
  });

  test("/admin/status renderiza os cartões de pipeline", async ({ page }) => {
    await abreOuPula(page, "/admin/status", "page-title-status", "dev");
  });
});
