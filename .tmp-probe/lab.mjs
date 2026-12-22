import { chromium } from 'playwright';
const REF = 'doufsxqlfjyuvxuezpln';
const now = Math.floor(Date.now()/1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const uid = '11111111-1111-1111-1111-111111111111';
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'lab@test.dev', email_confirmed_at: new Date().toISOString(), phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: 'Lab' }, identities: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
const jwt = b64({alg:'HS256',typ:'JWT'}) + '.' + b64({sub:uid,email:'lab@test.dev',aud:'authenticated',role:'authenticated',exp:now+86400,iat:now,session_id:'22222222-2222-2222-2222-222222222222'}) + '.sig';
const session = { access_token: jwt, token_type: 'bearer', expires_in: 86400, expires_at: now+86400, refresh_token: 'r', user };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
const reqs = [];
await ctx.route(/doufsxqlfjyuvxuezpln\.supabase\.co/, async (route) => {
  const r = route.request();
  const u = r.url();
  const acc = r.headers()['accept'] || '';
  reqs.push(r.method() + ' ' + u.replace('https://doufsxqlfjyuvxuezpln.supabase.co',''));
  if (u.includes('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) });
  if (u.includes('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) });
  if (u.includes('/rest/v1/') || u.includes('/functions/v1/')) {
    const single = acc.includes('pgrst.object') || (r.headers()['accept']||'').includes('object+json');
    return route.fulfill({ status: 200, contentType: 'application/json', body: single ? '{}' : '[]' });
  }
  return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});
await ctx.addInitScript(([key, sess]) => {
  try { localStorage.setItem(key, JSON.stringify(sess)); } catch {}
}, ['sb-' + REF + '-auth-token', session]);
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,200)); });
await p.goto('http://127.0.0.1:8099/produtos', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
console.log('URL final:', p.url());
console.log('title:', await p.title());
console.log('h1:', await p.locator('h1').first().innerText().catch(()=>'(sem h1)'));
console.log('reqs count:', reqs.length, reqs.slice(0,12));
console.log('errs:', errs.slice(0,6));
await p.screenshot({ path: '.tmp-probe/lab.png' });
await b.close();
