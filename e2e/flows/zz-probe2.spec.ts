import { test, expect } from "../fixtures/test-base";
import { gotoAndSettle } from "../helpers/nav";
import { loginAs } from "../helpers/auth";

test("probe: radiogroup por card (authed)", async ({ page }) => {
  await loginAs(page);
  await gotoAndSettle(page, "/produtos");
  const cards = page.locator('[data-testid="product-card"]');
  await expect(cards.first()).toBeVisible({ timeout: 30000 });
  const n = await cards.count();
  console.log("CARDS=" + n);
  for (let i = 0; i < n; i++) {
    const c = cards.nth(i);
    console.log(`CARD[${i}] radiogroup=${await c.locator('[role="radiogroup"]').count()} nome=${await c.getAttribute("data-product-name")}`);
  }
});
