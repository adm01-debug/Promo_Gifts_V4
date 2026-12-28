/**
 * Endereços de link público antigos (orçamento, kit, coleção e revista): abrem sem login e só
 * avisam que o link não está mais disponível.
 *
 * Os casos carregam @smoke de propósito: o job `e2e-smoke` do Deploy Gates roda
 * `--project=chromium-public --grep @smoke`.
 */
import { test, expect } from '../../fixtures/test-base';
import { basicA11yChecks, setMobileViewport } from '../_shared';

const ENDERECOS = [
  '/colecao-publica/token-que-nao-existe-123',
  '/revista-publica/token-que-nao-existe-123',
  '/r/abcde12345',
  '/aprovar/token-que-nao-existe-123',
  '/kit/token-que-nao-existe-123',
];
const AVISO = /Este link não está mais disponível/i;

test.describe('link público encerrado', () => {
  for (const endereco of ENDERECOS) {
    test(`@smoke ${endereco} mostra o aviso sem login [module:public]`, async ({ page }) => {
      await page.goto(endereco);
      await expect(page.getByText(AVISO)).toBeVisible({ timeout: 15000 });
      await expect(page).not.toHaveURL(/\/auth/);
    });
  }

  test('a11y básico @a11y', async ({ page }) => {
    await page.goto(ENDERECOS[0] ?? '/');
    await basicA11yChecks(page);
  });

  test('sem overflow horizontal no mobile @mobile', async ({ page }) => {
    await setMobileViewport(page);
    await page.goto(ENDERECOS[0] ?? '/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
