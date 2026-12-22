import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 800, height: 900 } });
await p.goto('file://' + process.cwd() + '/.tmp-probe/probe2.html');
await p.waitForTimeout(2500);
console.log(await p.locator('#out').innerText());
await b.close();
