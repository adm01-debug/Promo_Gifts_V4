import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
const p = await ctx.newPage();
const t0 = Date.now();
await p.goto('http://127.0.0.1:8099/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(4000);
console.log('URL apos boot:', p.url(), 'ms=', Date.now() - t0);
// preencher o form de login se estiver na tela
const email = p.locator('input[type="email"], input[name="email"], #email').first();
if (await email.count() && await email.isVisible().catch(()=>false)) {
  console.log('form de login presente -> sem sessao');
} else {
  console.log('sem form de login (sessão ausente mas app carregou?)');
}
// elementos essenciais
const info = await p.evaluate(() => ({
  bodyOverflow: getComputedStyle(document.body).overflow,
  scrollLock: document.body.hasAttribute('data-scroll-locked'),
  headerH: getComputedStyle(document.documentElement).getPropertyValue('--header-h'),
}));
console.log(info);
await p.screenshot({ path: '.tmp-probe/boot.png' });
await b.close();
