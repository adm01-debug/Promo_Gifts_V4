import { test } from '../../fixtures/test-base';
import { gotoAndSettle } from '../../helpers/nav';
import { loginAs } from '../../helpers/auth';

test.describe('DIAG card', () => {
  test.beforeEach(async ({ page }) => { await loginAs(page); });
  test('DIAG clique no card', async ({ page }) => {
    await gotoAndSettle(page, '/produtos');
    const cards = page.locator('[data-testid="product-card"]');
    await cards.first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
    const n = await cards.count();
    console.log('DIAG CARDS:', n);
    if (n === 0) return;
    const card = cards.first();
    const h = card.getByRole('heading').first();
    console.log('DIAG URL ANTES:', page.url());
    console.log('DIAG BOX h3:', JSON.stringify(await h.boundingBox()));
    console.log('DIAG BOX card:', JSON.stringify(await card.boundingBox()));
    console.log('DIAG TOPO:', await h.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return t ? `${t.tagName}|${t.getAttribute('data-testid') || ''}|${String(t.className).slice(0, 100)}` : 'null';
    }));
    await h.click();
    await page.waitForTimeout(3000);
    console.log('DIAG URL DEPOIS:', page.url());
  });
});
