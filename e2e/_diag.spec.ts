import { test } from '@playwright/test';
test('diagnostico card', async ({ page }) => {
  await page.goto('https://www.promogifts.com.br/produtos', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(15000);
  console.log('URL:', page.url());
  console.log('BODY:', (await page.locator('body').innerText()).slice(0, 400).replace(/\n+/g, ' | '));
  console.log('CARDS:', await page.locator('[data-testid="product-card"]').count());
});
