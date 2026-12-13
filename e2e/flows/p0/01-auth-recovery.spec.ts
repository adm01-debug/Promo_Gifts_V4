/**
 * P0 — Auth recovery: sessão expirada, auth offline, logout global.
 * Política: SSOT em e2e/fixtures/selectors.ts — somente data-testid.
 *
 * Contrato real do app (verificado em src/routes/AppRoutes.tsx,
 * src/components/layout/ProtectedRoute.tsx e src/pages/auth/Auth.tsx):
 *   - a tela de login é `/auth` (não `/login`);
 *   - rota protegida sem sessão → `<Navigate to="/auth" state={{ from }} />`, ou seja o
 *     destino volta por `location.state.from`, não por `?returnTo=`;
 *   - o destino pós-login é resolvido por `resolveRedirectTarget`
 *     (state.from → `?redirect=` → sessionStorage → `/`).
 * Estes specs estavam com `test.skip` incondicional apontando para `/login?returnTo=`,
 * rota que nunca existiu neste app — era impossível desbloqueá-los sem corrigir o alvo.
 */
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";
import { gotoAndSettle } from "../../helpers/nav";
import { mockSessionExpired } from "./_mocks";

test.describe("P0 — Auth recovery", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("auth retornando 503 mostra erro amigável e mantém form interativo", async ({ page }) => {
    await page.route(/\/auth\/v1\/token/, route =>
      route.fulfill({ status: 503, body: JSON.stringify({ error: "service_unavailable" }) }),
    );
    await gotoAndSettle(page, "/auth");
    // `e2eName()` nomeia RECURSOS (contém espaços) — em e-mail reprova no
    // zod do loginForm e o submit nem chega no auth, logo nenhum toast sobe.
    await page.fill(Sel.login.email, `auth-recovery-${Date.now()}@example.com`);
    await page.fill(Sel.login.password, `Senha-${Date.now()}!`);
    await page.locator(Sel.login.submit).first().click();
    // O app nunca teve banner global de erro de auth; a superfície é o toast.
    await expect(page.locator(Sel.app.toast).first()).toBeVisible();
    await expect(page.locator(Sel.login.submit).first()).toBeEnabled();
  });

  test("sessão expirada durante navegação leva a /auth preservando o destino", async ({ page }) => {
    await mockSessionExpired(page);
    await gotoAndSettle(page, "/produtos");
    await expect(page).toHaveURL(/\/auth/, { timeout: 15_000 });
    // O destino original é preservado no history state do router (state.from),
    // não como query string `returnTo`.
    const preservedFrom = await page.evaluate(() => {
      const entry = (window.history.state ?? {}) as { usr?: { from?: { pathname?: string } } };
      return entry.usr?.from?.pathname ?? null;
    });
    expect(preservedFrom).toBe("/produtos");
  });

  test("rota protegida sem sessão redireciona para /auth", async ({ page }) => {
    await gotoAndSettle(page, "/produtos");
    await expect(page).toHaveURL(/\/auth/, { timeout: 15_000 });
    await expect(page.locator(Sel.login.form)).toBeVisible();
  });

  test("nova aba em rota protegida também cai no login (sem sessão compartilhada)", async ({
    context,
  }) => {
    const second = await context.newPage();
    await gotoAndSettle(second, "/produtos");
    await expect(second).toHaveURL(/\/auth/, { timeout: 15_000 });
  });
});
