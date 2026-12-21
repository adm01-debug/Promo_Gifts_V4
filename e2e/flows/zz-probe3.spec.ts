import { test, expect } from "../fixtures/test-base";
import { loginAs } from "../helpers/auth";

test("probe: card e nome", async ({ page }) => {
  await loginAs(page);
  await page.goto("/produtos", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  console.log("URL=" + page.url());
  const cards = page.locator('[data-testid="product-card"]');
  console.log("CARDS=" + (await cards.count()));
  const nomes = page.locator('[data-testid="product-card-name"]');
  console.log("NOMES=" + (await nomes.count()));
  const grid = page.locator('[data-testid="virtualized-product-grid"]');
  console.log("GRID=" + (await grid.count()));
  await expect(nomes.first()).toBeVisible({ timeout: 20000 });
});
