import { test } from '@playwright/test';
test('diagnostico card', async ({ page }) => {
  await page.goto('https://www.promogifts.com.br/produtos', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="product-card"]', { timeout: 45000 }).catch(() => {});
  const cards = page.locator('[data-testid="product-card"]');
  const n = await cards.count();
  console.log('CARDS:', n);
  if (n > 0) {
    const card = cards.first();
    const h = card.getByRole('heading').first();
    console.log('URL ANTES:', page.url());
    console.log('BOX heading:', JSON.stringify(await h.boundingBox()));
    console.log('BOX card:', JSON.stringify(await card.boundingBox()));
    console.log('ELEMENTO NO PONTO:', await h.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
      return top ? `${top.tagName}[${top.getAttribute('aria-label')||''}].${String(top.className).slice(0,120)}` : 'null';
    }));
    await h.click();
    await page.waitForTimeout(3000);
    console.log('URL DEPOIS:', page.url());
  }
});
