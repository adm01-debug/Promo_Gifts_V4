import { chromium } from 'playwright';
import { makeCtx } from './stub.mjs';
const b = await chromium.launch();
const ctx = await makeCtx(b, { width: 1280, height: 720 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
const tree = await p.evaluate(() => {
  const h1 = document.querySelector('[data-testid="page-title-produtos"]');
  const sticky = h1.closest('.sticky');
  const out = [];
  const walk = (e, d) => {
    if (d > 3) return;
    const b = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    if (d >= 1 || e === sticky) out.push(' '.repeat(d*2) + e.tagName + ' [' + e.getAttribute('data-testid') + '] cls=' + (e.className||'').toString().slice(0,85) + ' r=[' + [b.x,b.y,b.right,b.bottom].map(Math.round).join(',') + '] flex=' + cs.flex + ' ws=' + cs.flexWrap);
    if (d < 3) for (const c of e.children) walk(c, d+1);
  };
  walk(sticky, 0);
  return out.join('\n');
});
console.log(tree);
await b.close();
