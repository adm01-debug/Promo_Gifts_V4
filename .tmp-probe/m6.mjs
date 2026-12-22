import { chromium } from 'playwright';
import { makeCtx } from './stub.mjs';
const b = await chromium.launch();
const ctx = await makeCtx(b, { width: 1280, height: 720 });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const snap = () => p.evaluate(() => {
  const ov = [...document.querySelectorAll('.fixed.inset-0.z-50')].map(e => ({ cls: e.className.toString().slice(0,60), hidden: e.getAttribute('aria-hidden'), parentText: (e.parentElement?.innerText||'').slice(0,80).replace(/\n/g,'|') }));
  const openDlg = [...document.querySelectorAll('[role="dialog"][data-state="open"]')].map(e => (e.innerText||'').slice(0,120).replace(/\n/g,'|'));
  return { overlays: ov, openDialogs: openDlg, testids: [...document.querySelectorAll('[data-testid]')].map(e=>e.getAttribute('data-testid')).filter(t=>/modal|dialog|welcome|setup|guide|tour/i.test(t)).slice(0,10) };
});
for (const [i, ms] of [[0,0],[1,1500],[2,2500],[3,4000]]) { if (i) await p.waitForTimeout(ms); console.log('t+' + (i*1500) + 'ms', JSON.stringify(await snap())); }
await b.close();
