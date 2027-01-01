import { test } from './fixtures/test-base';
test('sonda rotas', async ({ page }) => {
  await page.goto('/produtos');
  await page.waitForTimeout(3000);
  const html = await page.content();
  console.log('HTML_LEN=' + html.length);
  const scripts = await page.evaluate(() => Array.from(document.scripts).map((s) => s.src).filter(Boolean).slice(0, 30));
  console.log('SCRIPTS=' + scripts.length);
  for (const s of scripts) console.log('  js ' + new URL(s).pathname);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push('PAGEERROR ' + e.message.slice(0, 300)));
  await page.goto('/dashboard');
  await page.waitForTimeout(4000);
  console.log('DASH_TEXTO=' + (await page.locator('body').innerText()).slice(0, 200).replace(/\n+/g, ' | '));
  console.log('ERROS=' + erros.length);
  for (const e of erros) console.log('  ' + e);
});
