import { test, expect } from '@playwright/test';
test('probe: sortBy=price-desc vai para a URL', async ({ page }) => {
  await page.goto('/produtos', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="catalog-sort-trigger"]').click();
  await page.locator('[data-testid="catalog-sort-item-price-desc"]').click();
  await expect(page).toHaveURL(/[?&]sortBy=price-desc/);
});
