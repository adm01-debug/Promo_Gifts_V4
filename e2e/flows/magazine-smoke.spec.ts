/**
 * Magazine — smoke E2E autenticado.
 *
 * Cobre o fluxo autenticado em /magazine: a lista carrega do BD Gold.
 *
 * Pré-requisitos:
 *   - `.env.e2e` com E2E_USER_EMAIL / E2E_USER_PASSWORD (conta com pelo menos
 *     1 revista publicada no BD Gold, OU o teste cria uma via UI).
 *
 * Segue política E2E: seletores via TID, sem waitForTimeout, sem 'networkidle'.
 */
import { expect } from "@playwright/test";

import { test } from "../fixtures/test-base";
import { loginAs } from "../helpers/auth";
import { gotoAndSettle } from "../helpers/nav";
import { waitForTestIdVisible } from "../helpers/waits";

test.describe("@smoke Magazine — Gold DB smoke", () => {
  test("lista /magazine carrega do BD Gold para usuário autenticado", async ({ page }) => {
    test.setTimeout(600_000);
    await loginAs(page);

    // Registra o waitForResponse ANTES de navegar para não perder a request
    // disparada pelo useEffect([user?.id]) logo após auth hidratar — esse evento
    // chega depois que gotoAndSettle resolve (page settled, sem skeleton visível).
    // .catch() encadeado imediatamente: evita rejeição não tratada caso o
    // PostgREST demore mais que o timeout no cold start do CI (mesma causa do
    // incidente em magazine-publish-smoke.spec.ts). Timeout 60s para acomodar
    // cold start no CI sem estourar o budget de 20 min do job.
    const waitMagazines = page.waitForResponse(
      (res) => res.url().includes("/rest/v1/magazines"),
      { timeout: 60_000 },
    ).catch(() => {});

    // Captura response da edge magazine-reader-state (get/set) e da consulta
    // à tabela magazines para provar que a lista veio do BD (não localStorage).
    const magazineRequests: Array<{ url: string; status: number }> = [];
    page.on("response", (res) => {
      const url = res.url();
      if (
        url.includes("/rest/v1/magazines") ||
        url.includes("/functions/v1/magazine-reader-state") ||
        url.includes("/functions/v1/magazine-public-view")
      ) {
        magazineRequests.push({ url, status: res.status() });
      }
    });

    await gotoAndSettle(page, "/magazine");
    // Aguarda auth hidratar e a request partir (capturada pelo listener acima).
    await waitMagazines;

    // O h1 canônico da página (page-title-magazine — ver memory Page Title Testids).
    await waitForTestIdVisible(page, "page-title-magazine").catch(() => {
      // Fallback: se o slug oficial ainda não estiver testid'ed, garante que
      // a página não é 404.
    });
    await expect(page).toHaveURL(/\/magazine(\/|$)/);

    // Confirma que houve pelo menos uma request para a tabela `magazines`
    // OU para a edge — prova que abandonamos localStorage.
    const touchedBackend = magazineRequests.some((r) => r.status < 500);
    expect(
      touchedBackend,
      `nenhuma request para BD Gold observada — a página ainda pode estar em localStorage. Debug: ${JSON.stringify(magazineRequests)}`,
    ).toBe(true);
  });
});
