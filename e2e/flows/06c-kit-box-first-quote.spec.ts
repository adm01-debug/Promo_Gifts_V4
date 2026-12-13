/**
 * E2E — Kit Maker, Fluxo 2: quem monta o kit começando pela caixa.
 *
 * Por que existe (auditoria 2026-11-28, testes-qa-e2e linhas 5/7/11): os specs
 * de kit só exercitavam o percurso "itens primeiro". `useKitBuilder` reordena o
 * wizard por `flow` (`getWizardSteps(flow)`, useKitBuilder.ts:529) e a landing
 * oferece "Começar pela caixa" (KitMakerLanding.tsx:331-356), mas nenhum teste
 * entrava por esse caminho — se a ordem invertida quebrasse, ninguém veria.
 *
 * Duas camadas, de propósito:
 *   1. navegação (roda SEMPRE, não escreve nada): landing → caixa → passo Caixa
 *      ativo primeiro, avançar leva ao passo Itens (ordem invertida) e o passo
 *      Caixa continua reabrível com a caixa escolhida preservada;
 *   2. orçamento real (opt-in `E2E_ALLOW_PROD_KIT_QUOTE=1`, mesmo contrato do
 *      06b): caixa → itens → personalização → resumo → "Criar Orçamento", com
 *      leitura do ledger de idempotência, linhas e total no banco.
 *
 * ESCRITA EM PRODUÇÃO: o orçamento criado fica preso pela FK
 * `kit_quote_requests.quote_id → quotes(id) ON DELETE RESTRICT`, então o
 * `e2e-cleanup` não consegue apagá-lo. Remoção manual (admin): achar por
 * `quotes.tags->>'kit_name' LIKE '[E2E] kit-box-first %'`, apagar antes a linha
 * de `kit_quote_requests` com esse `quote_id` e só então o `quotes`.
 * Roda só em `chromium-authed` (1 orçamento por execução).
 */
import { test, expect, requireAuth } from '../fixtures/test-base';
import type { Page } from '@playwright/test';
import { gotoAndSettle } from '../helpers/nav';
import { requireE2EBaseUrl } from '../helpers/require-env-base-url';
import {
  assertKitQuotePersisted,
  parseBRL,
  supabaseAnonKey,
} from '../helpers/kit-quote-rest';

const ALLOW_PROD_WRITE = process.env.E2E_ALLOW_PROD_KIT_QUOTE === '1';

async function enterBoxFirstFlow(page: Page) {
  const skipTour = page.getByRole('button', { name: /Pular tour/i });
  if (
    await skipTour
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false)
  )
    await skipTour.click();

  const startBtn = page.getByRole('button', { name: /Começar pela caixa/i });
  await expect(startBtn).toBeVisible({ timeout: 10_000 });
  await startBtn.click();
  await expect(page.locator('[data-testid="kit-builder-container"]')).toBeVisible();
}

async function goToNextStep(page: Page) {
  const next = page.locator('[data-testid="wizard-next"]');
  await expect(next).toBeEnabled({ timeout: 10_000 });
  await next.click();
}

test.describe('Kit Maker — caixa primeiro: ordem dos passos', () => {
  test.beforeEach(() => {
    requireAuth();
  });

  test('entra pela landing no passo Caixa e avança para Itens (ordem invertida)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await gotoAndSettle(page, '/montar-kit');
    await enterBoxFirstFlow(page);

    // Passo 1 do percurso caixa-primeiro é a caixa, não os itens.
    await expect(page.locator('[data-testid="wizard-step-box"]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    await expect(page.locator('[data-testid="wizard-step-items"]')).not.toHaveAttribute(
      'aria-current',
      'step',
    );

    const firstBox = page.locator('[data-testid="box-option"]').first();
    const boxesReady = await firstBox
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    test.skip(
      !boxesReady,
      'Catálogo sem caixas ativas neste ambiente (dado), não defeito de código — o percurso caixa-primeiro não tem o que escolher',
    );
    await firstBox.click();

    await goToNextStep(page);
    await expect(page.locator('[data-testid="wizard-step-items"]')).toHaveAttribute(
      'aria-current',
      'step',
    );

    // O passo já concluído continua reabrível — o vendedor volta para trocar a caixa.
    await page.locator('[data-testid="wizard-step-box"]').click();
    await expect(page.locator('[data-testid="wizard-step-box"]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    await expect(page.locator('[data-testid="box-option"]').first()).toBeVisible({
      timeout: 20_000,
    });
  });
});

test.describe('Kit Maker — caixa primeiro: orçamento ponta a ponta REAL (escreve em produção)', () => {
  test.skip(
    !ALLOW_PROD_WRITE,
    'Escreve orçamento real em produção (FK RESTRICT impede limpeza) — rode só com E2E_ALLOW_PROD_KIT_QUOTE=1',
  );
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium-authed',
      'Grava orçamento real em produção — roda só em chromium-authed',
    );
    requireAuth();
  });

  // Um retry criaria um SEGUNDO orçamento real (nova página = novo request_id).
  test.describe.configure({ retries: 0 });

  test('monta kit pela caixa, cria o orçamento e confere ledger, itens e total', async ({
    page,
  }) => {
    test.skip(!supabaseAnonKey(), 'Sem VITE_SUPABASE_PUBLISHABLE_KEY — não dá para ler o banco');
    const supabaseUrl = requireE2EBaseUrl();
    test.setTimeout(180_000);

    const kitName = `[E2E] kit-box-first ${Date.now()}`;

    await gotoAndSettle(page, '/montar-kit');
    await enterBoxFirstFlow(page);

    // Caixa primeiro
    const firstBox = page.locator('[data-testid="box-option"]').first();
    const boxesReady = await firstBox
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    test.skip(
      !boxesReady,
      'Catálogo sem caixas ativas neste ambiente (dado), não defeito de código — o percurso caixa-primeiro não tem o que escolher',
    );
    await firstBox.click();

    // Itens: 2 produtos do catálogo
    await goToNextStep(page);
    const itemOptions = page.locator('[data-testid="item-option"]');
    const itemsReady = await itemOptions
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!itemsReady, 'Catálogo sem itens ativos neste ambiente (dado), não defeito de código');
    await itemOptions.nth(0).click();
    await itemOptions.nth(1).click();
    await expect(page.locator('[data-testid="remove-kit-item"]')).toHaveCount(2);

    const nameInput = page.locator('[data-testid="kit-name-input"]');
    await nameInput.fill(kitName);
    await nameInput.press('Enter');

    // Personalização (nenhuma) → resumo
    await goToNextStep(page);
    await goToNextStep(page);
    await expect(page.locator('[data-testid="kit-summary-total"]')).toBeVisible({
      timeout: 20_000,
    });

    const createBtn = page.getByRole('button', { name: /Criar Orçamento/i });
    const minQtyToast = page
      .locator('[data-sonner-toast]')
      .filter({ hasText: /Quantidade abaixo do mínimo/i });
    const quoteUrl = /\/orcamentos\/([0-9a-f-]{36})(?:[/?#]|$)/;

    // Se o pedido mínimo de algum item for > 1, o app recusa antes de gravar e
    // diz o mínimo; ajusta a quantidade de kits e tenta de novo uma única vez.
    let summaryTotal = Number.NaN;
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(
        createBtn,
        'botão "Criar Orçamento" deve habilitar (preço, estoque e validade do kit confirmados)',
      ).toBeEnabled({ timeout: 30_000 });
      summaryTotal = parseBRL(await page.locator('[data-testid="kit-summary-total"]').innerText());
      await createBtn.click();

      const outcome = await Promise.race([
        page
          .waitForURL(quoteUrl, { timeout: 45_000 })
          .then(() => 'created' as const)
          .catch(() => null),
        minQtyToast
          .first()
          .waitFor({ state: 'visible', timeout: 45_000 })
          .then(() => 'min-qty' as const)
          .catch(() => null),
      ]);
      if (outcome === 'created') break;
      expect(
        outcome,
        'sem redirecionamento para /orcamentos/<id> nem aviso de mínimo — veja o toast de erro no trace',
      ).toBe('min-qty');

      expect(attempt, 'mínimo de compra ainda violado após ajustar a quantidade').toBe(0);
      const toastText = await minQtyToast.first().innerText();
      const mins = [...toastText.matchAll(/mín\.\s*(\d+)/g)].map((m) => Number(m[1]));
      expect(mins.length, `toast sem mínimo legível: ${toastText}`).toBeGreaterThan(0);
      await page.locator('#kit-qty').fill(String(Math.max(...mins)));
      await page.locator('#kit-qty').blur();
      await minQtyToast.first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => null);
    }

    const quoteId = page.url().match(quoteUrl)?.[1];
    expect(quoteId, 'URL deve conter o UUID do orçamento criado').toBeTruthy();
    expect(Number.isFinite(summaryTotal) && summaryTotal > 0, 'total do resumo do kit').toBe(true);

    await expect(page.locator('[data-testid="page-title-quote-view"]')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/Or[çc]amento n[ãa]o encontrado/i)).toHaveCount(0);

    await assertKitQuotePersisted(page, supabaseUrl, quoteId!, kitName, summaryTotal, 3);
  });
});