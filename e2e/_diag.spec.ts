import { test } from '@playwright/test';
test('diagnostico card', async ({ page }) => {
  await page.goto('http://localhost:8080/produtos', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(12000);
  const card = page.locator('[data-testid="product-card"]').first();
  const n = await page.locator('[data-testid="product-card"]').count();
  console.log('CARDS:', n);
  if (n > 0) {
    console.log('URL ANTES:', page.url());
    const h = card.getByRole('heading').first();
    console.log('BOX heading:', JSON.stringify(await h.boundingBox()));
    console.log('BOX card:', JSON.stringify(await card.boundingBox()));
    console.log('ELEMENTO NO PONTO DO HEADING:', await h.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return top ? `${top.tagName}.${top.className}`.slice(0, 200) : 'null';
    }));
    await h.click();
    await page.waitForTimeout(2500);
    console.log('URL DEPOIS:', page.url());
  }
});
