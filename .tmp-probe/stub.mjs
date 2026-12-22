export const REF = 'doufsxqlfjyuvxuezpln';
const now = Math.floor(Date.now()/1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const uid = '11111111-1111-1111-1111-111111111111';
const iso = new Date().toISOString();
export const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'lab@test.dev', email_confirmed_at: iso, phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: 'Lab' }, identities: [], created_at: iso, updated_at: iso };
export const profile = { id: uid, user_id: uid, email: 'lab@test.dev', full_name: 'Lab Teste', role: 'vendedor', avatar_url: null, phone: null, department: 'Comercial', is_active: true, last_login_at: iso, preferences: null, created_at: iso, updated_at: iso };
const jwt = b64({alg:'HS256',typ:'JWT'}) + '.' + b64({sub:uid,email:'lab@test.dev',aud:'authenticated',role:'authenticated',exp:now+86400,iat:now,session_id:'22222222-2222-2222-2222-222222222222'}) + '.sig';
export const session = { access_token: jwt, token_type: 'bearer', expires_in: 86400, expires_at: now+86400, refresh_token: 'r', user };
export async function makeCtx(browser, { width = 1280, height = 720, products = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/doufsxqlfjyuvxuezpln\.supabase\.co/, async (route) => {
    const r = route.request();
    const u = r.url();
    const acc = r.headers()['accept'] || '';
    const single = acc.includes('pgrst.object') || acc.includes('object+json');
    if (u.includes('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) });
    if (u.includes('/auth/v1/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) });
    if (u.includes('/rest/v1/rpc/get_profile_and_roles')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ profile, roles: ['vendedor'] }) });
    if (r.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0' }, body: '' });
    if (u.includes('/rest/v1/consent_logs')) { const iso2 = new Date().toISOString(); const rows = [{ kind: 'terms', version: '2026-05-16', accepted_at: iso2 }, { kind: 'privacy', version: '2026-05-16', accepted_at: iso2 }]; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? rows[0] : rows) }); }
    if (u.includes('/rest/v1/user_onboarding')) { const row = { id: '33333333-3333-3333-3333-333333333333', user_id: uid, has_completed_tour: true, current_step: 5 }; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? row : [row]) }); }
    if (u.includes('/rest/v1/profiles')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? profile : [profile]) });
    if (u.includes('/rest/v1/products') && !u.includes('count')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(single ? {} : products) });
    if (u.includes('/rest/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', body: single ? '{}' : '[]' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await ctx.addInitScript(([key, sess]) => { try { localStorage.setItem(key, JSON.stringify(sess)); } catch {} }, ['sb-' + REF + '-auth-token', session]);
  return ctx;
}
export const rect = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), flex: cs.flex, minW: cs.minWidth, shrink: cs.flexShrink, ws: cs.whiteSpace, disp: cs.display }; }, sel);
