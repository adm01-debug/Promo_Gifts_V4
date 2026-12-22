import { chromium } from 'playwright';
import { makeCtx, rect } from './stub.mjs';
const b = await chromium.launch();
const ctx = await makeCtx(b, { width: 1280, height: 720 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(7000);
console.log('h1:', (await p.locator('h1').first().innerText()).replace(/\n/g,' | '));
const chain = await p.evaluate(() => {
  const out = [];
  let e = document.querySelector('[data-testid="page-title-produtos"]');
  while (e && e !== document.body) {
    const r = e.getBoundingClientRect();
    out.push({ tag: e.tagName, cls: (e.className || '').toString().slice(0, 110), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) });
    e = e.parentElement;
  }
  return out;
});
for (const c of chain) console.log(JSON.stringify(c));
const kids = await p.evaluate(() => {
  const h1 = document.querySelector('[data-testid="page-title-produtos"]');
  let row = h1; while (row && !row.className.toString().includes('flex-wrap')) row = row.parentElement;
  return [...row.children].map(c => { const r = c.getBoundingClientRect(); return { testid: c.getAttribute('data-testid'), cls: c.className.toString().slice(0,100), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; });
});
console.log('ROW CHILDREN:'); for (const k of kids) console.log(JSON.stringify(k));
console.log('h1 box:', await rect(p, '[data-testid="page-title-produtos"]'));
console.log('search input:', await rect(p, 'input[placeholder="Buscar produtos..."]'));
console.log('actions:', await rect(p, '[data-testid="superfiltro-toolbar-actions"]'));
console.log('layout:', await rect(p, '[data-testid="layout-popover-trigger"]'));
console.log('aside:', await rect(p, 'aside'));
console.log('main:', await rect(p, 'main'));
await p.screenshot({ path: '.tmp-probe/lab.png' });
await b.close();
