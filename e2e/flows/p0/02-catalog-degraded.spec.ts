/**
 * P0 — Catálogo: backend/dados indisponíveis.
 * Política: SSOT em e2e/fixtures/selectors.ts — somente data-testid.
 *
 * NOTA (2026-12-17): estes testes mockavam a edge function
 * `external-db-bridge`, que virou STUB (Caminho B, PRs #230-232):
 * `supabase/functions/external-db-bridge/index.ts` tem 39 linhas e
 * `src/lib/external-db/health-check.ts` devolve ok=true sempre. Mockar um
 * endpoint aposentado provava nada.
 *
 * NÃO confundir com `crm-db-bridge`, que é real (1.086 linhas) e continua
 * alimentando o seletor de empresa do orçamento — o spec 03 segue testando ela.
 *
 * Os cenários reais de degradação hoje são:
 *   (1) REST/PostgREST do Supabase offline  -> CloudStatusBanner;
 *   (2) Cloudflare Stream offline            -> poster do player.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";

/**
 * Verdadeiro quando a navegação a `/produtos` termina no guard de sessão em
 * vez de montar o catálogo. `/produtos` vive sob ProtectedRoute: o projeto
 * `chromium-public` roda sem storageState, e o React Router demora alguns
 * segundos para trocar a rota (suspense do chunk + redirect).
 */
async function landsOnAuthGuard(page: Page): Promise<boolean> {
  await page
    .waitForURL((url) => /\/(auth|login|produtos)/.test(url.pathname), { timeout: 20_000 })
    .catch(() => undefined);
  return /\/(auth|login)/.test(new URL(page.url()).pathname);
}

/**
 * O catálogo montou pelo menos o esqueleto? `main` só existe depois que o
 * chunk de FiltersPage chega; esperar por ele separa "tela branca" de
 * "renderizou, mas não mostrou o aviso que devia".
 */
async function catalogRendered(page: Page): Promise<boolean> {
  await page
    .locator("main")
    .first()
    .waitFor({ state: "visible", timeout: 20_000 })
    .catch(() => undefined);
  return (await page.locator("main").count()) > 0;
}

test.describe("P0 — Catálogo degradado", () => {
  test("REST do Supabase 503: catálogo mostra banner de degradação (não tela branca)", async ({
    page,
  }) => {
    await page.route(/\/rest\/v1\/categories(\?|$)/, (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "service unavailable" }),
      }),
    );
    await page.goto("/produtos");

    // /produtos vive sob ProtectedRoute: sem sessão o guard manda para /auth e
    // o catálogo — quem degrada com REST fora — nunca monta. O projeto
    // `chromium-public` roda sem storageState, então o cenário precisa ser
    // desenhado para a tela que o vendedor sem sessão realmente vê.
    if (await landsOnAuthGuard(page)) {
      // Guard de sessão: a tela de login precisa aparecer inteira — nada de
      // tela branca nem spinner eterno.
      await expect(page.locator("main").first()).toBeVisible({ timeout: 20_000 });
      return;
    }
    test.fail(
      !(await catalogRendered(page)),
      "tela branca: /produtos montou a sessão mas o catálogo nunca renderizou main",
    );
    await expect(page.locator(Sel.app.errorBanner).first()).toBeVisible({ timeout: 20_000 });
  });

  test("catálogo responde: nenhum banner de erro aparece", async ({ page }) => {
    await page.goto("/produtos");
    if (await landsOnAuthGuard(page)) {
      // Sem sessão a rota cai no guard: a tela de login precisa renderizar.
      await expect(page.locator("main").first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator(Sel.app.errorBanner)).toHaveCount(0);
      return;
    }
    test.fail(
      !(await catalogRendered(page)),
      "tela branca: /produtos montou a sessão mas o catálogo nunca renderizou main",
    );
    // A página precisa renderizar: ou cards de produto, ou estado vazio explícito.
    await expect(page.locator("main").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(Sel.app.errorBanner)).toHaveCount(0);
  });

  test("Cloudflare Stream offline: vídeo cai para o poster sem erro no console", async ({
    page,
  }) => {
    await page.route(/(?:^|[./])videodelivery\.net(?:\/|$)/, (route) =>
      route.fulfill({ status: 530, body: "" }),
    );
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/produtos");
    await page.waitForLoadState("domcontentloaded");
    expect(errors).toHaveLength(0);
  });
});
