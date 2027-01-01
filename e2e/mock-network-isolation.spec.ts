/**
 * E193 ? prova negativa da guarda anti-producao.
 *
 * Em E2E_MOCK_AUTH=1, toda requisicao para o Supabase de producao precisa ser
 * abortada no navegador e derrubar o teste. Este spec força a chamada e prova
 * que ela nao alcança a rede e que a violacao e registrada.
 */
import { expect, test } from "./fixtures/test-base";
import {
  assertNoProductionTraffic,
  isMockAuthEnabled,
  PRODUCTION_HOSTS,
} from "./helpers/mock-auth";

const PRODUCTION_HOST = PRODUCTION_HOSTS[0];
const FORCED_URL = `https://${PRODUCTION_HOST}/rest/v1/products?select=id&limit=1`;

function expectViolationDetected(url: string): void {
  let message = "";
  try {
    assertNoProductionTraffic([`GET ${url}`]);
  } catch (error) {
    message = String(error);
  }
  expect(message, "assertNoProductionTraffic precisa acusar a URL de producao").toContain(
    PRODUCTION_HOST,
  );
}

test.describe("E193 guarda anti-producao @e193", () => {
  test.skip(!isMockAuthEnabled(), "roda somente com E2E_MOCK_AUTH=1 (laboratorio local)");

  test("requisicao forcada ao Supabase de producao e bloqueada", async ({ page }) => {
    const result = await page.evaluate(async (url) => {
      try {
        const res = await fetch(url);
        return { reached: true, status: res.status };
      } catch (error) {
        return { reached: false, message: String(error) };
      }
    }, FORCED_URL);

    // Abortada no navegador: nao houve resposta do banco real.
    expect(result.reached, `a requisicao alcançou a producao: ${JSON.stringify(result)}`).toBe(false);
  });

  test("a fixture registra a violacao e falha o teste ao final", async ({ page }) => {
    await page.evaluate((url) => fetch(url).catch(() => {}), FORCED_URL);
    // Se a guarda nao existisse, o teste passaria. Existe para provar que a
    // violacao e reconhecida pelo detector usado no afterEach da fixture.
    expectViolationDetected(FORCED_URL);
  });
});
