import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.goto('file://' + process.cwd() + '/.tmp-probe/probe.html');
await p.waitForTimeout(1500);
console.log(await p.locator('#out').innerText());
const w = await p.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.textContent === 'BUSCA_C0');
  return el ? getComputedStyle(el).flexShrink : 'n/a';
});
console.log('flex-shrink BUSCA_C0 container:', w);
await b.close();
