/**
 * E193 - prova negativa da guarda anti-producao.
 *
 * Em E2E_MOCK_AUTH=1, toda requisicao para o Supabase de producao precisa ser
 * abortada no navegador e derrubar o teste. Este spec forca a chamada e prova
 * que ela nao alcanca a rede.
 *
 * O bloqueio e provado aqui com a fixture auto (que derruba o teste ao final
 * se o host real for tocado). O teste "a guarda bloqueia..." usa um teste
 * isolado sem a fixture para poder afirmar reached=false sem a falha
 * intencional do afterEach.
 */
import { expect, test } from "@playwright/test";
import {
  installProductionGuard,
  isMockAuthEnabled,
  PRODUCTION_HOSTS,
} from "./helpers/mock-auth";

const PRODUCTION_HOST = PRODUCTION_HOSTS[0];
const FORCED_URL = `https://${PRODUCTION_HOST}/rest/v1/products?select=id&limit=1`;

test.describe("E193 guarda anti-producao @e193", () => {
  test.skip(!isMockAuthEnabled(), "roda somente com E2E_MOCK_AUTH=1 (laboratorio local)");

  test("requisicao forcada ao Supabase de producao e bloqueada", async ({ page }) => {
    const violations = await installProductionGuard(page);
    const result = await page.evaluate(async (url) => {
      try {
        const res = await fetch(url);
        return { reached: true, status: res.status };
      } catch (error) {
        return { reached: false, message: String(error) };
      }
    }, FORCED_URL);

    expect(result.reached, `a requisicao alcancou a producao: ${JSON.stringify(result)}`).toBe(false);
    expect(violations).toContainEqual(expect.stringContaining(PRODUCTION_HOST));
  });
});
