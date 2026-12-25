/**
 * Rota pública `/colecao-publica/:token` — coleção compartilhada sem login.
 *
 * Diferente das outras rotas públicas, esta não usa edge function: a
 * autorização é a RLS por `share_token` (policies "Public can view collection
 * by valid share token" e "Public can view items of public collections").
 * Por isso a suíte não usa `buildPublicTokenSuite`, que mocka RPC de edge.
 *
 * Os casos de token inválido carregam @smoke de propósito: o job `e2e-smoke`
 * do Deploy Gates roda `--project=chromium-public --grep @smoke`, e é assim
 * que esta rota ganha cobertura em PR. Antes dela, `e2e/routes/public/**` não
 * era executado por nenhum workflow — foi por isso que as specs das rotas
 * `/kit/:token`, `/dossie/:token` e `/approve/:token` nunca acusaram que as
 * páginas não existiam.
 */
import { test, expect } from '../../fixtures/test-base';
import { basicA11yChecks, setMobileViewport } from '../_shared';

const INVALID_TOKEN = 'token-que-nao-existe-123';
const INVALID_COPY = /Link inválido ou expirado/i;

test.describe('colecao-publica', () => {
  test('@smoke token inexistente mostra link inválido [module:public]', async ({ page }) => {
    await page.goto(`/colecao-publica/${INVALID_TOKEN}`);
    await expect(page.getByText(INVALID_COPY)).toBeVisible({ timeout: 15000 });
  });

  test('@smoke a rota abre sem login (não redireciona para /auth)', async ({ page }) => {
    await page.goto(`/colecao-publica/${INVALID_TOKEN}`);
    await expect(page).not.toHaveURL(/\/auth/);
    await expect(page.getByText(INVALID_COPY)).toBeVisible({ timeout: 15000 });
  });

  test('não oferece ação de edição ao visitante anônimo', async ({ page }) => {
    await page.goto(`/colecao-publica/${INVALID_TOKEN}`);
    await expect(page.getByRole('button', { name: /editar/i })).toHaveCount(0);
  });

  test('a11y básico @a11y', async ({ page }) => {
    await page.goto(`/colecao-publica/${INVALID_TOKEN}`);
    await basicA11yChecks(page);
  });

  test('sem overflow horizontal no mobile @mobile', async ({ page }) => {
    await setMobileViewport(page);
    await page.goto(`/colecao-publica/${INVALID_TOKEN}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
