/**
 * Prova temporária (branch descartável, não é para merge): SavedArtworkThumbnail
 * na produção. Nenhum kit tem arte salva, então a arte é injetada só na resposta
 * recebida pelo navegador; toda gravação de kit é abortada.
 * O nome casa o glob da suíte `rupture-horizon` do e2e-stock.yml para rodar sem mudar workflow.
 */
import { expect } from "@playwright/test";

import { test } from "../fixtures/test-base";
import { loginAs } from "../helpers/auth";
import { gotoAndSettle } from "../helpers/nav";

test.use({ baseURL: "https://www.promogifts.com.br", storageState: { cookies: [], origins: [] } });

const ARTE =
  "https://doufsxqlfjyuvxuezpln.supabase.co/storage/v1/object/public/personalization-images/e2e-prova/arte-salva.png";

test("prova arte salva: miniatura aparece em /montar-kit na produção", async ({ page }) => {
  test.setTimeout(180_000);
  await loginAs(page, "user");

  await page.route(/\/rest\/v1\/rpc\/(save|delete|duplicate)_custom_kit/, (route) => route.abort());
  let kitId = "";
  await page.route(/\/rest\/v1\/custom_kits/, async (route) => {
    const metodo = route.request().method();
    if (metodo === "OPTIONS") return route.continue();
    if (metodo !== "GET" && metodo !== "HEAD") return route.abort();
    const response = await route.fetch();
    const body = await response.json().catch(() => null);
    if (!body) return route.fulfill({ response });
    for (const row of Array.isArray(body) ? body : [body]) {
      if (!row?.box_data || !row?.items_data?.length) continue;
      kitId ||= row.id;
      const dados = row.personalization_data ?? { items: {} };
      row.personalization_data = { ...dados, box: { ...dados.box, enabled: false, artworkUrl: ARTE } };
    }
    await route.fulfill({ response, json: body });
  });

  await gotoAndSettle(page, "/meus-kits");
  await expect.poll(() => kitId, { timeout: 30_000 }).not.toBe("");

  const assinatura = page.waitForResponse(
    /storage\/v1\/object\/sign\/personalization-images\/e2e-prova/,
    { timeout: 90_000 },
  );
  await gotoAndSettle(page, `/montar-kit?kit=${kitId}`);
  await page.getByTestId("wizard-step-personalization").click();

  await expect(page.getByText("Artes usadas neste kit")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reutilizar arte salva" })).toBeVisible();
  const resposta = await assinatura;
  console.log(
    `[PROVA-ARTE] url=${page.url()} miniatura=visivel assinatura=${resposta.status()} em=${new Date().toISOString()}`,
  );
});
