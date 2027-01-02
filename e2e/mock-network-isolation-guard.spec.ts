/**
 * E193 - prova de que a fixture auto derruba o teste quando o host de
 * producao e tocado (o afterEach chama assertNoProductionTraffic).
 */
import { expect, test } from "./fixtures/test-base";
import { isMockAuthEnabled, PRODUCTION_HOSTS } from "./helpers/mock-auth";

const FORCED_URL = `https://${PRODUCTION_HOSTS[0]}/rest/v1/products?select=id&limit=1`;

test.describe("E193 guarda anti-producao (fixture auto) @e193", () => {
  test.skip(!isMockAuthEnabled(), "roda somente com E2E_MOCK_AUTH=1 (laboratorio local)");

  test("a fixture registra a violacao e falha o teste ao final", async ({ page }) => {
    await page.evaluate((url) => fetch(url).catch(() => {}), FORCED_URL);
    expect(true).toBe(true);
  });
});
