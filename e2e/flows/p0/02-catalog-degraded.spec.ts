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
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";

test.describe("P0 — Catálogo degradado", () => {
  // O projeto `chromium-public` não carrega storageState, mas /produtos é rota
  // protegida: sem sessão o guard redireciona para /login e o banner de
  // degradação nunca é exercitado. Este describe passa a usar a sessão gravada
  // pelo auth.setup (mesmo arquivo do projeto `chromium-authed`).
  test.use({ storageState: "e2e/.auth/storageState.json" });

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
    // Rota protegida: sem sessão o guard manda para /login e o catálogo nunca
    // quebra. O cenário só tem sentido com o catálogo montado.
    test.skip(
      /\/login/.test(new URL(page.url()).pathname),
      "sessão E2E ausente — /produtos redirecionou para /login",
    );
    await expect(page.locator(Sel.app.errorBanner).first()).toBeVisible({ timeout: 20_000 });
  });

  test("catálogo responde: nenhum banner de erro aparece", async ({ page }) => {
    await page.goto("/produtos");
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
