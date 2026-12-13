/**
 * A11y dos tooltips de status — itera TODOS os 14 badges canônicos do SSOT
 * `QUOTE_ROW_BADGE_STYLES` e valida, por foco via teclado:
 *   - `aria-describedby` é injetado pelo Radix quando o tooltip abre
 *   - o elemento referenciado contém EXATAMENTE a copy do SSOT
 *
 * Itera também os chips do topo.
 *
 * No banco canônico 11 dos 14 badges são semeáveis: `cancelled` é aceito
 * pelo CHECK `valid_quote_status` e inserido normalmente — o seed resolve
 * `organization_id` para satisfazer a RLS de `quotes`. `quote_approved`,
 * `quote_rejected` e `converted` são status do Promo Champions que o banco recusa
 * gravar pelo Gifts (migration 20261224190000) e ficam fora da iteração.
 */
import { test, expect, requireLiveDatabaseAuth } from '../fixtures/test-base';
import { gotoAndSettle } from '../helpers/nav';
import { Sel } from '../fixtures/selectors';
import { seedQuotesForStatusChips, ALL_BADGE_KEYS } from '../helpers/quotes-status-seed';
import {
  QUOTE_ROW_BADGE_STYLES,
  CHIP_TOOLTIPS,
} from '../../src/components/quotes/QuotesStatusChips';

test.describe('A11y: tooltips de status (aria-describedby + teclado)', () => {
  test.beforeEach(() => requireLiveDatabaseAuth());

  test('badges: cada um dos 14 status expõe tooltip via foco com a copy correta', async ({
    page,
  }) => {
    await gotoAndSettle(page, '/orcamentos');
    const seed = await seedQuotesForStatusChips(page);
    if (seed.skipped != null) {
      test.skip(true, `seed falhou: ${seed.skipped}`);
    }
    await gotoAndSettle(page, '/orcamentos');
    await expect(page.locator(Sel.page.title('orcamentos')).first()).toBeVisible({
      timeout: 10_000,
    });

    const unreachable = seed.perTarget.filter((t) => !t.seeded).map((t) => t.badge_key);
    // Sanity: só os 3 status do Promo Champions ficam sem seed (20261224190000).
    expect(unreachable.sort()).toEqual(['converted', 'quote_approved', 'quote_rejected']);

    const reachable = ALL_BADGE_KEYS.filter((key) => !unreachable.includes(key));
    expect(reachable).toHaveLength(11);

    for (const key of reachable) {
      const badge = page.locator(Sel.quotesList.statusBadge(key)).first();
      await expect(badge, `badge ${key} deve estar na lista`).toBeVisible({
        timeout: 10_000,
      });
      await badge.scrollIntoViewIfNeeded();

      // Foco programático no trigger (igual a Tab para um usuário de teclado).
      await badge.focus();

      const tooltipId = await badge.getAttribute('aria-describedby');
      expect(tooltipId, `aria-describedby ausente em badge ${key}`).toBeTruthy();

      const tip = page.locator(Sel.quotesList.statusBadgeTooltip(key)).first();
      await expect(tip).toBeVisible({ timeout: 2_000 });
      // aria-describedby precisa apontar para o tooltip renderizado.
      await expect(tip).toHaveAttribute('id', tooltipId!);
      await expect(tip).toHaveText(QUOTE_ROW_BADGE_STYLES[key].description);

      // Fecha para o próximo ciclo (Esc é o atalho oficial do Radix).
      await page.keyboard.press('Escape');
    }
  });

  test('chips: foco via teclado abre tooltip com aria-describedby correto', async ({ page }) => {
    await gotoAndSettle(page, '/orcamentos');
    const seed = await seedQuotesForStatusChips(page);
    if (seed.skipped != null) {
      test.skip(true, `seed falhou: ${seed.skipped}`);
    }
    await gotoAndSettle(page, '/orcamentos');

    for (const chipKey of Object.keys(CHIP_TOOLTIPS)) {
      const chip = page.locator(Sel.quotesList.chip(chipKey));
      if ((await chip.count()) === 0) continue;

      await chip.focus();
      const tooltipId = await chip.getAttribute('aria-describedby');
      expect(tooltipId, `aria-describedby ausente em chip ${chipKey}`).toBeTruthy();

      const tip = page.locator(Sel.quotesList.chipTooltip(chipKey)).first();
      await expect(tip).toBeVisible({ timeout: 2_000 });
      await expect(tip).toHaveAttribute('id', tooltipId!);
      await expect(tip).toHaveText(CHIP_TOOLTIPS[chipKey]);
      await page.keyboard.press('Escape');
    }
  });
});
