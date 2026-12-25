/**
 * P0 — Admin / governança fora do ar.
 * Política: SSOT em e2e/fixtures/selectors.ts — somente data-testid.
 *
 * CORREÇÃO (2026-12-17): as rotas eram `/admin/diagnostico` e
 * `/admin/conexoes/status`; a primeira NÃO existe (a real é
 * `/admin/diagnosticos`, `src/routes/admin-routes.tsx:181`), então o teste
 * navegava para o 404 e nunca exercitava o cenário de falha.
 */
import { test, expect } from "../../fixtures/test-base";
import { Sel } from "../../fixtures/selectors";
import { mockAllEdgeFunctions5xx } from "./_mocks";

test.describe("P0 — Admin down", () => {
  test("todas as edge functions 503: admin não fica em loop de loading nem em tela branca", async ({
    page,
  }) => {
    await mockAllEdgeFunctions5xx(page);
    await page.goto("/admin/diagnosticos");
    // Sem sessão de admin o guard redireciona — em ambos os casos a árvore
    // precisa montar. O que se proíbe é a tela branca.
    await expect(page.locator("main, #root").first()).toBeVisible({ timeout: 20_000 });
    // O banner global de degradação é o sinal acionável quando o backend cai.
    const acionavel = page.locator(Sel.app.errorBanner).or(page.locator(Sel.app.accessDenied));
    await expect(acionavel.first()).toBeVisible({ timeout: 20_000 });
  });
});
