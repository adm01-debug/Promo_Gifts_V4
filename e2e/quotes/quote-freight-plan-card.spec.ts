/**
 * Plano de volumes dentro do orçamento (FreightPlanCard). Chega ao construtor pelo
 * caminho real: simulador de frete → "Levar para orçamento".
 *
 * Tags: @freight @quotes @e2e
 */
import { test, expect, requireAuth } from '../fixtures/test-base';
import { gotoAndSettle } from '../helpers/nav';

test.describe('Orçamento — plano de volumes @freight', () => {
  test.skip(
    !process.env.VITE_SUPABASE_URL || process.env.CI_SKIP_FREIGHT_E2E === '1',
    'Pulando: credenciais não configuradas ou CI_SKIP_FREIGHT_E2E=1',
  );

  test.beforeEach(() => requireAuth());

  test('mostra o plano dos itens e a prévia do cliente', async ({ page }) => {
    await gotoAndSettle(page, '/simulador-frete');
    await page.getByTestId('simulator-open-search').click();
    const search = page.getByPlaceholder(/buscar por nome, sku/i);
    await search.fill('caneta');
    await page
      .getByTestId(/product-search-option-/)
      .first()
      .click();

    const carry = page.getByTestId('simulator-carry-to-quote');
    await expect(carry).toBeEnabled({ timeout: 10_000 });
    await carry.click();
    await page.waitForURL(/\/orcamentos\/novo/, { timeout: 15_000 });

    const card = page.getByTestId('freight-plan-card');
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(
      card.getByRole('radio', { name: 'Misturar produtos na mesma caixa' }),
    ).toBeVisible();
    await expect(card.getByTestId('freight-plan-client-preview')).toHaveCount(0);

    await card.getByRole('switch', { name: 'Mostrar volumes ao cliente' }).click();

    await expect(card.getByTestId('freight-plan-client-preview')).toContainText(
      'Como o cliente verá',
    );
  });
});
