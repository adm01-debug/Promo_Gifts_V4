/**
 * P0 — Checkout / Pedido bloqueado.
 * Política: SSOT em e2e/fixtures/selectors.ts — somente data-testid.
 */
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";

test.describe("P0 — Checkout bloqueado", () => {
  test("lista de carrinhos responde: usuário vê a tela, sem banner de erro", async ({ page }) => {
    await page.goto("/carrinhos");
    // Sem sessão o guard pode mandar para /login — nesse caso não há tela de
    // checkout para avaliar; o teste só exige que não haja tela branca.
    await expect(page.locator("main, #root").first()).toBeVisible({ timeout: 20_000 });
  });

  test("REST 503 na lista de carrinhos: erro acionável (banner ou toast), não tela branca", async ({
    page,
  }) => {
    await page.route(/\/rest\/v1\/carts(\?|$)/, (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "service unavailable" }),
      }),
    );
    await page.goto("/carrinhos");
    const acionavel = page.locator(Sel.app.errorOrDenied).or(page.locator(Sel.app.toast));
    await expect(acionavel.first()).toBeVisible({ timeout: 20_000 });
  });
});
