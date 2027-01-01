import { test } from '@playwright/test';
import { loginAs } from './helpers/auth';
test('probe', async ({ page }) => {
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('rest-native') || m.text().includes('KitBuilder')) errs.push(m.text().slice(0, 300)); });
  page.on('response', async (r) => {
    if (r.url().includes('v_products_public')) errs.push('RESP ' + r.status() + ' ' + r.url().slice(0, 500) + ' => ' + (await r.text()).slice(0, 200));
  });
  await loginAs(page, 'admin');
  await page.goto('http://127.0.0.1:8199/kit-builder', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(12000);
  console.log('ERRS:\n' + errs.join('\n'));
});
