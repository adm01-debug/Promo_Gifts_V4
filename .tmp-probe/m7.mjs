import { chromium } from 'playwright';
import { makeCtx } from './stub.mjs';
const b = await chromium.launch();
for (const width of [1280, 1024, 1366]) {
  const ctx = await makeCtx(b, { width, height: 720 });
  const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(6000);
  const r = await p.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.right), Math.round(b.bottom)]; };
    return { vw: innerWidth, h1: box('[data-testid="page-title-produtos"]'), search: box('input[placeholder="Buscar produtos..."]'), sort: box('[data-testid="catalog-sort-trigger"]'), layout: box('[data-testid="layout-popover-trigger"]'), actions: box('[data-testid="superfiltro-toolbar-actions"]') };
  });
  console.log(width, JSON.stringify(r));
  await ctx.close();
}
await b.close();
