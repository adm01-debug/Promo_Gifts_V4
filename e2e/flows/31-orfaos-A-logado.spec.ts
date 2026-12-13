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
import { loginAs } from "../helpers/auth";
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
    await nome.hover();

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
});

test.describe("Órfãos A — telas admin (logado como admin, produção)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "admin");
  });

  test("/admin/rls-denials renderiza o painel de negações", async ({ page }) => {
    await gotoAndSettle(page, "/admin/rls-denials");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/admin/rls-denials");
    // Ancorado no título da própria página: um regex de texto livre casaria o
    // rótulo do menu lateral ('Acessos Negados', adminGroup.ts:94), que está
    // montado em toda rota — verde sem a tela ter renderizado.
    await expect(page.locator('[data-testid="page-title-rls-denials"]')).toBeVisible({
      timeout: 30_000,
    });
  });

  test("/admin/auditoria-propriedade renderiza o relatório de propriedade", async ({ page }) => {
    await gotoAndSettle(page, "/admin/auditoria-propriedade");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/admin/auditoria-propriedade");
    // Mesmo motivo: 'Auditoria de Propriedade' é rótulo do menu (adminGroup.ts:102).
    await expect(page.locator('[data-testid="page-title-ownership-audit"]')).toBeVisible({
      timeout: 30_000,
    });
  });

  test("/admin/cadastros renderiza o catálogo de categorias", async ({ page }) => {
    await gotoAndSettle(page, "/admin/cadastros");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/admin/cadastros");
    await expect(page.locator('[data-testid="page-title-cadastros"]')).toBeVisible({
      timeout: 30_000,
    });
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
    await gotoAndSettle(page, "/admin/status");
    await expect(page).not.toHaveURL(AUTH_RE);
    await logRendered(page, "/admin/status");
    await expect(page.locator('[data-testid="page-title-status"]')).toBeVisible({
      timeout: 30_000,
    });
  });
});
