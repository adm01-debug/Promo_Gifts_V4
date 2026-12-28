import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'dev' }];
    if (url.pathname === '/auth/v1/admin/users') {
      return new Response(JSON.stringify({ message: 'boom' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return [];
  },
);

Deno.test({
  name: 'erro ao listar contas mantém os cabeçalhos do contrato',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const res = await handler(
      new Request('http://edge.local/force-global-logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer h.e.s' },
        body: JSON.stringify({ confirm: 'FORCE_LOGOUT_ALL' }),
      }),
    );
    assertEquals(res.status, 500);
    assertEquals((await res.json()).error, 'db_error');
    assert(res.headers.get('x-contract-version'), [...res.headers.keys()].join());
  },
});
