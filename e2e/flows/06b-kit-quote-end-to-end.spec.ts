/**
 * E2E ponta a ponta REAL — orçamento criado pelo Kit Maker (/montar-kit).
 *
 * Por que existe (auditoria 2026-11-28, P0 #58): `kit_quote_requests` estava
 * vazia em produção e os specs de kit (06-kit-builder, 26-catalog-to-kit-flow,
 * kit-builder) param no resumo — nenhum chamava `create_kit_quote_transactional`
 * de verdade. Este spec monta um kit com 2 itens + caixa, clica em
 * "Criar Orçamento", confere a tela do orçamento criado e lê no banco (SELECT
 * com a sessão do próprio vendedor, sob RLS) a linha do ledger de idempotência,
 * os itens e o total.
 *
 * ESCRITA EM PRODUÇÃO — OPT-IN OBRIGATÓRIO:
 *   Não há banco de staging; o E2E aponta para o Supabase de produção. O
 *   orçamento criado fica preso pela FK `kit_quote_requests.quote_id →
 *   quotes(id) ON DELETE RESTRICT`, então o cleanup `e2e-cleanup` não consegue
 *   apagá-lo. Por isso o spec só roda com `E2E_ALLOW_PROD_KIT_QUOTE=1`
 *   (decisão do dono); sem a flag ele é pulado, inclusive no nightly.
 *   O kit e o orçamento levam o nome `[E2E] kit-quote <timestamp>` (em
 *   `quotes.notes` e `quotes.tags.kit_name`) para identificação. O
 *   `client_name` fica no padrão do app ("Cliente a definir") de propósito:
 *   com prefixo `[E2E]` o DELETE em lote do `e2e-cleanup` bateria na FK
 *   RESTRICT e falharia para todos os orçamentos de teste.
 *   Remoção manual (admin): achar os orçamentos por
 *   `quotes.tags->>'kit_name' LIKE '[E2E] kit-quote %'`, apagar antes a linha
 *   de `kit_quote_requests` com esse `quote_id` e só então o `quotes`.
 *   Roda só no projeto `chromium-authed` (1 orçamento por execução, não 1 por
 *   navegador/projeto do playwright.config.ts).
 *
 * Requisitos: E2E_USER_EMAIL/PASSWORD (storageState do setup),
 * VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY para a leitura via REST.
 */
import type { Page } from '@playwright/test';

import { test, expect, requireAuth } from '../fixtures/test-base';
import { gotoAndSettle } from '../helpers/nav';
import { requireE2EBaseUrl } from '../helpers/require-env-base-url';

const ALLOW_PROD_WRITE = process.env.E2E_ALLOW_PROD_KIT_QUOTE === '1';
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  '';

// Um retry criaria um SEGUNDO orçamento real (nova página = novo request_id).
test.describe.configure({ retries: 0 });

/** "R$ 1.234,56" → 1234.56 */
function parseBRL(raw: string): number {
  const m = raw.match(/-?[\d.]+,\d{2}/);
  if (!m) return Number.NaN;
  return Number(m[0].replace(/\./g, '').replace(',', '.'));
}

/** SELECT via PostgREST com o JWT da sessão do app (RLS do próprio vendedor). */
async function restSelect<T>(page: Page, baseUrl: string, pathAndQuery: string): Promise<T> {
  const result = await page.evaluate(
    async ({ url, anonKey, path }) => {
      let jwt = '';
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        if (!k.startsWith('sb-') || !k.endsWith('-auth-token')) continue;
        try {
          jwt = JSON.parse(localStorage.getItem(k) ?? '{}')?.access_token ?? '';
        } catch {
          /* noop */
        }
        if (jwt) break;
      }
      if (!jwt) return { ok: false, status: 0, body: 'JWT ausente no localStorage' };
      const res = await fetch(`${url}/rest/v1/${path}`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${jwt}` },
      });
      return { ok: res.ok, status: res.status, body: await res.text() };
    },
    { url: baseUrl.replace(/\/$/, ''), anonKey: SUPABASE_ANON_KEY, path: pathAndQuery },
  );
  expect(result.ok, `GET ${pathAndQuery} → ${result.status}: ${result.body}`).toBe(true);
  return JSON.parse(result.body) as T;
}

async function exitLandingState(page: Page) {
  const skipTour = page.getByRole('button', { name: /Pular tour/i });
  if (
    await skipTour
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false)
  )
    await skipTour.click();
  const startBtn = page.getByRole('button', { name: /Começar pelos itens/i });
  await expect(startBtn).toBeVisible({ timeout: 10_000 });
  await startBtn.click();
  await expect(page.locator('[data-testid="kit-builder-container"]')).toBeVisible();
}

async function goToNextStep(page: Page) {
  const next = page.locator('[data-testid="wizard-next"]');
  await expect(next).toBeEnabled({ timeout: 10_000 });
  await next.click();
}

interface KitQuoteRequestRow {
  request_id: string;
  user_id: string;
  quote_id: string;
  payload_hash: string;
}
interface QuoteRow {
  id: string;
  seller_id: string;
  status: string;
  total: number;
  notes: string | null;
  tags: { source?: string; kit_name?: string; kit_quantity?: number } | null;
}
interface QuoteItemRow {
  product_id: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
  personalization_cost: number | null;
  discount_amount: number | null;
  sort_order: number;
  kit_group_id: string | null;
  kit_name: string | null;
}

test.describe('Kit Maker — orçamento ponta a ponta REAL (escreve em produção)', () => {
  // Skip no nível do describe: decidido na coleta, sem abrir navegador nem
  // tocar a rede quando a flag não foi dada.
  test.skip(
    !ALLOW_PROD_WRITE,
    'Escreve orçamento real em produção (FK RESTRICT impede limpeza) — rode só com E2E_ALLOW_PROD_KIT_QUOTE=1',
  );
  test.beforeEach(({}, testInfo) => {
    // Cada projeto do playwright.config.ts gravaria o seu próprio orçamento real.
    test.skip(
      testInfo.project.name !== 'chromium-authed',
      'Grava orçamento real em produção — roda só em chromium-authed',
    );
    requireAuth();
  });

  test('monta kit com 2 itens + caixa, cria o orçamento e confere ledger, itens e total', async ({
    page,
  }) => {
    test.skip(!SUPABASE_ANON_KEY, 'Sem VITE_SUPABASE_PUBLISHABLE_KEY — não dá para ler o banco');
    const supabaseUrl = requireE2EBaseUrl();
    test.setTimeout(180_000);

    const kitName = `[E2E] kit-quote ${Date.now()}`;

    await gotoAndSettle(page, '/montar-kit');
    await exitLandingState(page);

    // ── Itens: 2 produtos do catálogo ativo (1 unidade de cada por kit)
    await expect(page.locator('[data-testid="wizard-step-items"]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    const itemOptions = page.locator('[data-testid="item-option"]');
    await expect(itemOptions.first()).toBeVisible({ timeout: 15_000 });
    await itemOptions.nth(0).click();
    await itemOptions.nth(1).click();
    await expect(page.locator('[data-testid="remove-kit-item"]')).toHaveCount(2);

    const nameInput = page.locator('[data-testid="kit-name-input"]');
    await nameInput.fill(kitName);
    await nameInput.press('Enter');

    // ── Caixa → personalização (nenhuma) → resumo
    await goToNextStep(page);
    const firstBox = page.locator('[data-testid="box-option"]').first();
    await expect(firstBox).toBeVisible({ timeout: 15_000 });
    await firstBox.click();
    await goToNextStep(page);
    await goToNextStep(page);
    await expect(page.locator('[data-testid="kit-summary-total"]')).toBeVisible({
      timeout: 15_000,
    });

    const createBtn = page.getByRole('button', { name: /Criar Orçamento/i });
    const minQtyToast = page
      .locator('[data-sonner-toast]')
      .filter({ hasText: /Quantidade abaixo do mínimo/i });
    const quoteUrl = /\/orcamentos\/([0-9a-f-]{36})(?:[/?#]|$)/;

    // ── Criar orçamento. Se o pedido mínimo de algum item for > 1, o app
    //    recusa antes de gravar e diz o mínimo; ajusta a quantidade de kits
    //    para esse mínimo (1 unidade por kit) e tenta de novo uma única vez.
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

    // ── Tela do orçamento criado
    await expect(page.locator('[data-testid="page-title-quote-view"]')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/Or[çc]amento n[ãa]o encontrado/i)).toHaveCount(0);

    // ── Banco (somente SELECT, RLS do vendedor)
    const ledger = await restSelect<KitQuoteRequestRow[]>(
      page,
      supabaseUrl,
      `kit_quote_requests?quote_id=eq.${quoteId}&select=request_id,user_id,quote_id,payload_hash`,
    );
    expect(ledger, 'exatamente 1 linha no ledger de idempotência').toHaveLength(1);
    expect(ledger[0].payload_hash).toMatch(/^[0-9a-f]{32}$/);

    const quotes = await restSelect<QuoteRow[]>(
      page,
      supabaseUrl,
      `quotes?id=eq.${quoteId}&select=id,seller_id,status,total,notes,tags`,
    );
    expect(quotes).toHaveLength(1);
    const quote = quotes[0];
    expect(quote.seller_id, 'ledger e orçamento pertencem ao mesmo vendedor').toBe(
      ledger[0].user_id,
    );
    expect(quote.status).toBe('draft');
    expect(quote.tags?.source).toBe('kit-builder');
    expect(quote.tags?.kit_name).toBe(kitName);
    expect(quote.notes ?? '').toContain(kitName);
    expect(Number(quote.total), 'total gravado = total exibido no resumo do kit').toBeCloseTo(
      summaryTotal,
      2,
    );

    const items = await restSelect<QuoteItemRow[]>(
      page,
      supabaseUrl,
      `quote_items?quote_id=eq.${quoteId}&select=product_id,quantity,unit_price,subtotal,personalization_cost,discount_amount,sort_order,kit_group_id,kit_name&order=sort_order.asc`,
    );
    expect(items, 'caixa + 2 itens').toHaveLength(3);
    const groupIds = new Set(items.map((i) => i.kit_group_id));
    expect(groupIds.size, 'todas as linhas no mesmo kit_group_id').toBe(1);
    expect([...groupIds][0]).toBeTruthy();
    for (const item of items) {
      expect(item.kit_name).toBe(kitName);
      expect(item.product_id).toBeTruthy();
      expect(Number(item.quantity)).toBeGreaterThan(0);
      // Trigger fn_quote_items_calc_subtotal: subtotal já inclui personalização e desconto.
      expect(Number(item.subtotal)).toBeCloseTo(
        Number(item.quantity) * Number(item.unit_price) +
          Number(item.personalization_cost ?? 0) -
          Number(item.discount_amount ?? 0),
        2,
      );
    }
    const itemsTotal = items.reduce((sum, i) => sum + Number(i.subtotal), 0);
    expect(itemsTotal, 'soma das linhas = total do orçamento').toBeCloseTo(Number(quote.total), 2);
  });
});
