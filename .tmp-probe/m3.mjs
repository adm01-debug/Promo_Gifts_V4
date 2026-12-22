import { chromium } from 'playwright';
import { makeCtx } from './stub.mjs';
const b = await chromium.launch();
const ctx = await makeCtx(b, { width: 1280, height: 720 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(7000);
const out = await p.evaluate(() => {
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.right), Math.round(b.bottom)]; };
  const q = (s) => document.querySelector(s);
  const h1 = q('[data-testid="page-title-produtos"]');
  const row = h1.closest('.flex-wrap');
  const sticky = row.parentElement;
  return {
    vw: innerWidth, sx: window.scrollX, docSW: document.documentElement.scrollWidth,
    h1: r(h1),
    searchInput: r(q('input[placeholder="Buscar produtos..."]')),
    searchGroup: r(row.children[1]),
    stickyChildren: [...sticky.children].map(c => ({cls: c.className.slice(0,60), r: r(c)})),
    actions: r(q('[data-testid="superfiltro-toolbar-actions"]')),
    layout: r(q('[data-testid="layout-popover-trigger"]')),
    sort: r(q('[data-testid="catalog-sort-trigger"]')),
    presets: r(q('[data-testid="presets-bar"]') || [...document.querySelectorAll('button')].find(x => /preset/i.test(x.getAttribute('aria-label')||''))),
  };
});
console.log(JSON.stringify(out, null, 0));
// tentar clicar em Layout como o teste faz
const loc = p.locator('[data-testid="layout-popover-trigger"]');
const vis = await loc.isVisible().catch(()=>false);
console.log('layout isVisible:', vis);
if (vis) {
  try { await loc.click({ timeout: 4000 }); console.log('click OK'); }
  catch (e) { console.log('click FAIL:', String(e).split('\n')[0]); }
}
await b.close();
