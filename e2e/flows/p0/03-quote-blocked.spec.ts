/**
 * P0 — Orçamento bloqueado: CRM offline durante criação ou aprovação.
 * Política: SSOT em e2e/fixtures/selectors.ts — somente data-testid.
 */
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";
import { gotoAndSettle } from "../../helpers/nav";
import { loginAs } from "../../helpers/auth";
import { e2eName } from "../../fixtures/test-user";
import { mockCrmBridgeOffline } from "./_mocks";

test.describe("P0 — Orçamento bloqueado", () => {
<<<<<<< HEAD
=======
  test("bitrix-sync 502: orçamento abre e sinaliza a falha sem travar", async ({ page }) => {
    // /orcamentos/novo é rota protegida: sem sessão o guard manda para /auth.
    await loginAs(page);
    await mockBitrixWebhookFail(page);
    await gotoAndSettle(page, "/orcamentos/novo");
    await expect(page.locator(Sel.app.toast).or(page.locator(Sel.app.errorBanner))).toBeVisible();
  });

>>>>>>> 21a3ce5220 (fix(e2e): ativa os fluxos P0 de degradação contra o código real)
  test("crm-db-bridge 503: seletor de empresa cai pra busca local sem travar", async ({ page }) => {
    // `/orcamentos/novo` é rota protegida: sem sessão o ProtectedRoute manda
    // para /auth e o seletor de empresa nunca monta (o teste queimava os 120s
    // esperando `company-search-input`).
    await loginAs(page);
    await mockCrmBridgeOffline(page);
    await gotoAndSettle(page, "/orcamentos/novo");

    // O seletor de empresa vive no cabeçalho do builder. Com o CRM fora ele
    // precisa exibir o estado de indisponibilidade (ou o histórico local),
    // nunca travar em spinner nem afirmar que não existe nenhuma empresa.
    const searchInput = page.locator('[data-testid="company-search-input"]').first();
    await searchInput.click();
    await searchInput.fill(e2eName("crm-offline"));

    await expect(
      page
        .locator('[data-testid="company-search-offline"]')
        .or(page.locator('[data-testid="search-history-section"]')),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("aprovação pública: token inválido NÃO expõe outros orçamentos", async ({ page }) => {
    await page.goto("/aprovar/INVALID_TOKEN");
    await expect(page.locator(Sel.app.notFound).or(page.locator(Sel.app.errorBanner))).toBeVisible();
    expect(await page.locator(Sel.quote.items).count()).toBe(0);
  });
});
