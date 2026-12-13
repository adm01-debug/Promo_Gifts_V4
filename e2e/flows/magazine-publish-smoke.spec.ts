/**
 * Magazine — E2E do fluxo autenticado de PUBLICAÇÃO.
 *
 * Cobre o gap deixado por `magazine-smoke.spec.ts` (que só valida leitura):
 *   1. Autentica via `loginAs` (skip auto se .env.e2e ausente).
 *   2. Cria uma revista (magazine-create-btn).
 *   3. Preenche título com o marcador `autocleanMagazineTitle()`.
 *   4. Adiciona 1 produto (step "Produtos").
 *   5. Vai à etapa "Layout & Gerar" e clica em "Publicar".
 *   6. Concede permissão de clipboard APÓS navegação confirmada.
 *   7. Valida:
 *      - Toast de sucesso "Revista publicada com sucesso."
 *      - Clipboard contém uma URL no formato /revista-publica/<32 hex>
 *      - Aberta em uma nova aba pública, a URL renderiza sem redirecionar
 *        para /login e sem enviar header Authorization à edge
 *        magazine-public-view.
 *   8. Limpeza (`e2e/helpers/magazine-cleanup.ts`): o `afterEach` exclui a
 *      revista criada (mesmo em falha/timeout) pela RPC de exclusão do app,
 *      e o início do teste varre execuções mortas com o mesmo marcador.
 *
 * Convenções do projeto E2E:
 *   - Seletores via `[data-testid=...]` (memória E2E Selectors Policy).
 *   - Sem `waitForTimeout` / `networkidle`.
 *   - Nome do arquivo termina em `smoke.spec.ts` para rodar no project
 *     `chromium-smoke` do playwright.config.ts (mesmo perfil do
 *     `magazine-smoke.spec.ts` — UI login, sem storageState).
 *
 * Rodar localmente:
 *   npx playwright test e2e/flows/magazine-publish-smoke.spec.ts \
 *     --project=chromium-smoke
 *
 * Requer `.env.e2e` com E2E_USER_EMAIL / E2E_USER_PASSWORD apontando para
 * um usuário do BD Gold (doufsxqlfjyuvxuezpln). Sem essas variáveis, o
 * teste faz skip automático via `loginAs`.
 */
import { expect, type Page, type Response } from '@playwright/test';

import { test } from '../fixtures/test-base';
import { dismissOnboardingTour, loginAs } from '../helpers/auth';
import {
  retryAfterDelayMs,
  shouldRetryBackendStatus,
  shouldRetryBrowserError,
} from '../helpers/http-status';
import { gotoAndSettle, waitForRouteIdle } from '../helpers/nav';
import {
  autocleanMagazineTitle,
  readMagazineSession,
  softDeleteMagazine,
  sweepStaleAutocleanMagazines,
  type MagazineSession,
} from '../helpers/magazine-cleanup';

const PUBLIC_TOKEN_RE = /\/revista-publica\/([a-f0-9]{16,64})/i;
const MAGAZINE_LIST_ATTEMPTS = 3;

function isMagazineListResponse(res: Response) {
  const url = new URL(res.url());
  return res.request().method() === 'GET' && url.pathname === '/rest/v1/magazines';
}

async function openMagazineWhenBackendReady(page: Page): Promise<void> {
  const trace: string[] = [];

  for (let attempt = 1; attempt <= MAGAZINE_LIST_ATTEMPTS; attempt += 1) {
    const waitMagazinesReady = page.waitForResponse(isMagazineListResponse, {
      timeout: 120_000,
    });

    let response: Response;
    try {
      [response] = await Promise.all([waitMagazinesReady, gotoAndSettle(page, '/magazine')]);
    } catch (error) {
      trace.push(error instanceof Error ? error.name : 'erro desconhecido');
      if (!shouldRetryBrowserError(error, attempt, MAGAZINE_LIST_ATTEMPTS)) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new Error(
          `listagem de revistas falhou após ${attempt} tentativa(s); trace: ${trace.join(' -> ')}; ${detail}`,
        );
      }
      continue;
    }

    await expect(page).toHaveURL(/\/magazine(\/|$)/);

    trace.push(String(response.status()));

    if (response.ok()) {
      await dismissOnboardingTour(page);
      await expect(page.getByText('Carregando revistas…')).toBeHidden({ timeout: 120_000 });
      return;
    }

    const canRetry = shouldRetryBackendStatus(response.status(), attempt, MAGAZINE_LIST_ATTEMPTS);
    if (!canRetry) {
      throw new Error(
        `listagem de revistas falhou após ${attempt} tentativa(s); trace: ${trace.join(' -> ')}`,
      );
    }

    if (response.status() === 429) {
      const delayMs = retryAfterDelayMs(response.headers()['retry-after']);
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

test.describe('@smoke Magazine — fluxo autenticado de publicação', () => {
  test.setTimeout(600_000);

  // Revista criada por este teste + sessão usada para excluí-la no afterEach.
  let created: { id: string; session: MagazineSession } | null = null;

  test.afterEach(async ({ page }) => {
    if (!created) return;
    const { id, session } = created;
    created = null;
    // Prefere o JWT atual da página (o app renova a sessão); cai no capturado.
    const fresh = await readMagazineSession(page);
    await softDeleteMagazine(fresh.session ?? session, id);
  });

  test('publica revista e copia URL pública gerada', async ({ page, context }) => {
    await loginAs(page);

    // 1) Vai para /magazine e só inicia a mutação depois que a leitura real da
    // lista terminou. O predicado anterior aceitava qualquer resposta contendo
    // `/rest/v1/magazines` e engolia o timeout; com isso o teste clicava em
    // "Nova revista" enquanto o PostgREST ainda estava em cold start e deixava
    // leitura + escrita competirem pela mesma conexão.
    await openMagazineWhenBackendReady(page);

    // Sem sessão para limpar, não cria: falhar é melhor que deixar lixo no banco.
    const sessionResult = await readMagazineSession(page);
    if (!sessionResult.session) {
      throw new Error(`sem sessão para limpar a revista criada: ${sessionResult.reason}`);
    }
    const session = sessionResult.session;
    await sweepStaleAutocleanMagazines(session);

    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: new URL(page.url()).origin,
    });

    const createBtn = page.locator('[data-testid="magazine-create-btn"]').first();
    await createBtn.waitFor({ state: 'visible', timeout: 10_000 });
    await expect(createBtn).toBeEnabled();
    const waitCreateResponse = page.waitForResponse(
      (res) => {
        const url = new URL(res.url());
        return (
          res.request().method() === 'POST' && url.pathname === '/rest/v1/rpc/magazine_create_v2'
        );
      },
      { timeout: 120_000 },
    );
    const [createResponse] = await Promise.all([waitCreateResponse, createBtn.click()]);
    expect(createResponse.ok(), `magazine_create_v2 respondeu ${createResponse.status()}`).toBe(
      true,
    );
    const createdPayload = (await createResponse.json()) as { magazine_id?: string };
    expect(createdPayload.magazine_id, 'magazine_create_v2 não devolveu magazine_id').toBeTruthy();
    created = { id: String(createdPayload.magazine_id), session };
    await page.waitForURL(/\/magazine\/[a-f0-9-]{6,}/i, { timeout: 120_000 });
    await waitForRouteIdle(page);

    // 2) Preenche o título com o marcador reconhecido pela varredura.
    const title = autocleanMagazineTitle();
    const titleInput = page.locator('[data-testid="magazine-title-input"]').first();
    await titleInput.waitFor({ state: 'visible', timeout: 20_000 });
    await titleInput.fill(title);
    await titleInput.blur();

    // 3) Vai para o step "Produtos".
    const productsStep = page.locator('[data-testid="magazine-step-products"]').first();
    await productsStep.waitFor({ state: 'visible', timeout: 10_000 });
    await productsStep.click();

    const productSearch = page.locator('[data-testid="magazine-product-search"]').first();
    await productSearch.waitFor({ state: 'visible', timeout: 15_000 });

    const firstProductBtn = page
      .locator('button[aria-pressed][aria-label^="Selecionar "]:not([disabled])')
      .first();
    const catalogError = page.getByText('Catálogo indisponível');
    const catalogEmpty = page.getByText('Nenhum produto corresponde aos filtros.');
    await Promise.race([
      firstProductBtn.waitFor({ state: 'visible', timeout: 60_000 }),
      catalogError.waitFor({ state: 'visible', timeout: 60_000 }),
      catalogEmpty.waitFor({ state: 'visible', timeout: 60_000 }),
    ]);
    if (await catalogError.isVisible()) {
      const retryBtn = page.getByRole('button', { name: 'Tentar novamente' }).first();
      await retryBtn.click();
      await Promise.race([
        firstProductBtn.waitFor({ state: 'visible', timeout: 60_000 }),
        catalogError.waitFor({ state: 'visible', timeout: 60_000 }),
      ]);
    }
    const selectableProductCount = await firstProductBtn.count();
    expect(
      selectableProductCount,
      'catálogo de produtos indisponível ou vazio: o smoke de publicação não pode ser ignorado',
    ).toBeGreaterThan(0);
    await firstProductBtn.click();

    const addBtn = page.locator('[data-testid="magazine-product-add-btn"]').first();
    await expect(addBtn, "botão 'Adicionar' deve habilitar após seleção").toBeEnabled({
      timeout: 5_000,
    });
    const waitAddResponse = page.waitForResponse(
      (res) => {
        const url = new URL(res.url());
        return (
          res.request().method() === 'POST' && url.pathname === '/rest/v1/rpc/magazine_add_items_v2'
        );
      },
      { timeout: 120_000 },
    );
    const [addResponse] = await Promise.all([waitAddResponse, addBtn.click()]);
    expect(addResponse.ok(), `magazine_add_items_v2 respondeu ${addResponse.status()}`).toBe(true);

    // Aguarda o produto ser persistido na revista antes de navegar ao próximo step.
    // onAdd é async (escrita no Supabase); sem esse wait, goToStep('layout') vê
    // magazine.items ainda vazio, validateStep bloqueia a navegação e o botão
    // "Publicar" — exclusivo dos steps identity/layout — nunca aparece.
    // O ProductsStep exibe role="status">Produtos na revista apenas quando
    // magazine.items.length > 0, logo é prova de que o estado React foi atualizado.
    await expect(
      page.getByRole('status').filter({ hasText: 'Produtos na revista' }),
      'produto persistido deve aparecer na revista antes da troca de etapa',
    ).toBeVisible({ timeout: 60_000 });

    // 4) Vai para a etapa "Layout & Gerar" e clica em "Publicar".
    const layoutStep = page.locator('[data-testid="magazine-step-layout"]').first();
    await layoutStep.waitFor({ state: 'visible', timeout: 10_000 });
    await layoutStep.click();

    // waitFor com timeout maior: garante que o React re-renderizou o header
    // com o botão "Publicar" após a mudança de step (a transição é síncrona
    // mas a re-renderização pode demorar um ciclo).
    const publishBtn = page.getByRole('button', { name: /^Publicar$/ }).first();
    await publishBtn.waitFor({ state: 'visible', timeout: 30_000 });
    await expect(publishBtn, "'Publicar' deve estar habilitado com título+produto").toBeEnabled({
      timeout: 10_000,
    });

    const magazineUpdates: Array<{ status: number; token: string | null }> = [];
    page.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/rest/v1/rpc/magazine_publish_v2')) return;
      magazineUpdates.push({ status: res.status(), token: null });
    });

    await publishBtn.click();

    // 5) Valida toast de sucesso.
    const successToast = page.getByText(/Revista publicada com sucesso/i);
    await expect(successToast, "toast 'Revista publicada com sucesso.' não apareceu").toBeVisible({
      timeout: 15_000,
    });

    // 6) Valida clipboard.
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard, `clipboard vazio: ${clipboard}`).toMatch(PUBLIC_TOKEN_RE);
    const match = clipboard.match(PUBLIC_TOKEN_RE);
    const token = match?.[1];
    expect(token, 'token público não extraído da URL copiada').toBeTruthy();

    // 7) Prova que o RPC foi chamado com sucesso.
    const anyPublishedRow = magazineUpdates.find((r) => r.status >= 200 && r.status < 300);
    expect(
      anyPublishedRow,
      `nenhuma chamada bem-sucedida a magazine_publish_v2 observada. Trace: ${JSON.stringify(magazineUpdates)}`,
    ).toBeTruthy();

    // 8) Abre a URL pública em nova aba e valida ausência de auth.
    const publicPage = await context.newPage();
    const edgeCalls: Array<{ status: number; hasAuth: boolean }> = [];

    const edgeResponseReady = publicPage
      .waitForResponse((res) => res.url().includes('/functions/v1/magazine-public-view'), {
        timeout: 60_000,
      })
      .catch(() => null);

    publicPage.on('request', (req) => {
      if (req.url().includes('/functions/v1/magazine-public-view')) {
        edgeCalls.push({
          status: 0,
          hasAuth: Boolean(req.headers()['authorization']),
        });
      }
    });
    publicPage.on('response', (res) => {
      if (res.url().includes('/functions/v1/magazine-public-view')) {
        const last = edgeCalls[edgeCalls.length - 1];
        if (last) last.status = res.status();
      }
    });

    await publicPage.goto(clipboard, { waitUntil: 'domcontentloaded' });
    await expect(publicPage, 'URL pública NÃO deve redirecionar para /login').not.toHaveURL(
      /\/login/,
    );

    await edgeResponseReady;

    expect(
      edgeCalls.length,
      'edge magazine-public-view não foi chamada pela rota pública',
    ).toBeGreaterThan(0);
    const ok = edgeCalls.find((c) => c.status === 200);
    expect(ok, `edge não respondeu 200. Trace: ${JSON.stringify(edgeCalls)}`).toBeTruthy();
    expect(ok?.hasAuth, 'edge pública NÃO deve receber Authorization').toBeFalsy();

    await publicPage.close();
  });
});
