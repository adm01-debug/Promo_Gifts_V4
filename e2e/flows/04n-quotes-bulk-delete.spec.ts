/**
 * E2E — Cancelamento em lote de orçamentos: seleção → "Voltar" preserva →
 * falha mantém a seleção → sucesso limpa a seleção. O banco não é apagado.
 */
import { test, expect, requireAuth } from "../fixtures/test-base";
import { gotoAndSettle } from "../helpers/nav";
import { Sel } from "../fixtures/selectors";
import { seedQuotesForStatusChips } from "../helpers/quotes-status-seed";

test.use({ trace: "retain-on-failure", screenshot: "only-on-failure" });


test.describe("Fluxo: cancelamento em lote de orçamentos", () => {
  test.beforeEach(() => requireAuth());

  test("seleção → 'Voltar' preserva → falha mantém seleção → sucesso limpa", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // ── Seed: garante ao menos 2 orçamentos visíveis em "Todos". ──
    await gotoAndSettle(page, "/orcamentos");
    const seed = await seedQuotesForStatusChips(page);
    if (seed.skipped != null) { test.skip(true, `seed falhou: ${seed.skipped}`); }

    await gotoAndSettle(page, "/orcamentos");
    await expect(page.locator(Sel.page.title("orcamentos")).first()).toBeVisible({
      timeout: 10_000,
    });

    // Garante chip "Todos" pressionado para enxergar tudo.
    await page.locator('button[data-chip-key="all"]').click();

    // ── 1) SELEÇÃO ──
    const selectToggle = page.getByTestId("quotes-select-toggle");
    await expect(selectToggle).toBeVisible();
    await selectToggle.click();
    await expect(selectToggle).toHaveAttribute("aria-pressed", "true");

    const rowCheckboxes = page.getByRole("checkbox", { name: /selecionar orçamento/i });
    await expect(rowCheckboxes.first()).toBeVisible();

    // Sem nada marcado, o botão "Cancelar orçamentos" do topo NÃO existe.
    await expect(page.getByTestId("quotes-bulk-delete-top")).toHaveCount(0);

    // Marca 2 itens.
    await rowCheckboxes.nth(0).click();
    await rowCheckboxes.nth(1).click();

    const bulkDeleteTop = page.getByTestId("quotes-bulk-delete-top");
    await expect(bulkDeleteTop).toBeVisible();
    await expect(bulkDeleteTop).toContainText("(2)");

    // ── 2) CANCELAR PRESERVA SELEÇÃO ──
    await bulkDeleteTop.click();
    const dialog = page.getByTestId("quotes-bulk-delete-dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("quotes-bulk-delete-preview")).toBeVisible();

    await dialog.getByRole("button", { name: /voltar/i }).click();
    await expect(dialog).toBeHidden();

    // Seleção visual + botão devem continuar lá (requisito do PO).
    await expect(bulkDeleteTop).toBeVisible();
    await expect(bulkDeleteTop).toContainText("(2)");
    await expect(selectToggle).toHaveAttribute("aria-pressed", "true");

    // ── 3) FALHA DE REDE PRIMEIRO (mock antes do clique) ──
    // A RPC de cancelamento responde 503 → toast.error e seleção preservada.
    const CANCEL_RPC = /\/rest\/v1\/rpc\/soft_delete_quote/;
    let failedCalls = 0;
    await page.route(CANCEL_RPC, async (route) => {
      failedCalls += 1;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "service unavailable", code: "PGRST503" }),
      });
    });

    await bulkDeleteTop.click();
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("quotes-bulk-delete-confirm").click();
    await expect.poll(() => failedCalls, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(bulkDeleteTop).toContainText("(2)");
    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible({ timeout: 10_000 });

    // ── 4) SUCESSO (RPC simulada: nada é gravado) ──
    await page.unroute(CANCEL_RPC);
    let cancelCalls = 0;
    await page.route(CANCEL_RPC, async (route) => {
      cancelCalls += 1;
      await route.fulfill({ status: 204, body: "" });
    });

    if (!(await dialog.isVisible())) await bulkDeleteTop.click();
    await dialog.getByTestId("quotes-bulk-delete-confirm").click();
    await expect.poll(() => cancelCalls, { timeout: 20_000 }).toBeGreaterThan(0);
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByTestId("quotes-bulk-delete-top")).toHaveCount(0);
  });
});
