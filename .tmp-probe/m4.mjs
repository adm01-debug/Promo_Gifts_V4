import { chromium } from 'playwright';
import { makeCtx } from './stub.mjs';
const b = await chromium.launch();
const ctx = await makeCtx(b, { width: 1280, height: 720 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(7000);
const l = p.locator('[data-testid="layout-popover-trigger"]');
try { await l.click({ timeout: 3000 }); console.log('click OK'); }
catch (e) { console.log('FULL ERR:\n' + String(e).slice(0, 1800)); }
console.log('hit:', await p.evaluate(() => { const e = document.querySelector('[data-testid="layout-popover-trigger"]'); const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); const pe = (x) => { if (!x) return null; return x.tagName + '.' + (x.className||'').toString().slice(0,60) + ' pe=' + getComputedStyle(x).pointerEvents; }; return { at: pe(at), btn: pe(e), body: pe(document.body), html: pe(document.documentElement), bodyInline: document.body.getAttribute('style'), bodyClass: document.body.className }; }));
await b.close();
