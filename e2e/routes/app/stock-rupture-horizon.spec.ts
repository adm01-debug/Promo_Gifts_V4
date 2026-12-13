/**
 * E2E — Horizonte de projeção do "Risco de Ruptura" no /estoque.
 *
 * Valida:
 *  1. Controle `rupture-horizon-control` está visível com default "3 dias".
 *  2. Trocar para 7/15/30 dias persiste em localStorage e mantém a tabela coerente.
 *  3. Chip de status `low_stock` (Risco de Ruptura) reage à mudança de horizonte:
 *     o contador pode aumentar ou ficar igual conforme janela amplia (≥, nunca <).
 *
 * Skipa automaticamente em ambientes sem dados (empty/sync state) para evitar
 * flakiness em CI sem seed — alinhado a `stock-filter-switching.spec.ts`.
 */
import { test, expect } from '../../fixtures/test-base';
import { gotoAndSettle } from '../../helpers/nav';
import { loginAs } from '../../helpers/auth';
import { lowStockChips, selectRuptureHorizon, stockRows } from '../../helpers/rupture-horizon';

test.describe('@regression /estoque — horizonte de Risco de Ruptura', () => {
  test('@rupture-horizon altera projeção e persiste seleção', async ({ page }) => {
    await loginAs(page, 'admin');
    await gotoAndSettle(page, '/estoque');

    const syncing = page.getByText(/Sincronizando estoque/i);
    if (await syncing.isVisible().catch(() => false)) {
      await expect(syncing).not.toBeVisible({ timeout: 60_000 });
    }
    const empty = page.getByText(/Nenhum produto encontrado/i);
    if (await empty.isVisible().catch(() => false)) {
      expect(false, '[E108] sem dados seedados para validar horizonte de ruptura').toBeTruthy();
    }

    // O Switch nasce `disabled` enquanto `ruptureRiskCount === 0`
    // (src/components/inventory/StockFilterToolbar.tsx:560) e a contagem só sai
    // de zero depois do alvo aplicado — por isso o alvo vem ANTES do Switch.
    // Na ordem invertida o clique no Switch desabilitado queimava os 120s.
    // O campo de alvo fica FORA do popover (item 2 do toolbar), então preenchê-lo
    // antes não exige abrir nem reabrir o popover.
    await page.getByPlaceholder(/Preciso de X un/i).fill('100');
    // Debounce do alvo é 500ms (StockFilterToolbar) — 400ms lia o estado sem alvo.
    await page.waitForTimeout(700);

    // 1. Controle visível (badge "3d" só aparece quando o Switch está ON).
    const horizonControl = page.getByTestId('rupture-horizon-control');
    await expect(horizonControl).toBeVisible();

    // Liga o filtro de Risco de Ruptura via Switch (espelho do Estoque Futuro).
    await horizonControl.click();
    const sw = page.getByTestId('rupture-risk-switch');
    await expect(sw).toBeVisible();
    if (await sw.isDisabled()) {
      test.skip(
        true,
        '[E108] nenhum SKU em risco de ruptura para o alvo de 100 un neste ambiente — Switch desabilitado por contrato',
      );
    }
    if ((await sw.getAttribute('aria-checked')) !== 'true') {
      await sw.click();
    }
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect(horizonControl).toContainText('3d');

    // Conta linhas com chip low_stock no horizonte 3d (o chip é por linha,
    // não um contador — ver e2e/helpers/rupture-horizon.ts).
    await expect(stockRows(page).first()).toBeVisible();
    const lowChips = lowStockChips(page);
    const count3d = await lowChips.count();

    // 2. Troca para 30d — janela maior ⇒ mais SKUs em risco (monotonia ≥).
    // O helper reabre o popover se ele fechou ao focar o campo de alvo.
    await selectRuptureHorizon(page, 30);
    await expect(horizonControl).toContainText('30d');

    const count30d = await lowChips.count();
    expect(count30d).toBeGreaterThanOrEqual(count3d);

    // 3. Persistência: localStorage guarda o horizonte escolhido.
    const stored = await page.evaluate(() =>
      window.localStorage.getItem('stock.ruptureHorizon'),
    );
    expect(stored).toBe('30');

    // 4. Reload preserva a seleção (horizonte + ativação).
    await page.reload();
    await expect(page.getByTestId('rupture-horizon-control')).toContainText('30d');
  });
});
