import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'pessoa@example.test', aud: 'authenticated' };

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') return USER;
    if (url.pathname === '/rest/v1/login_attempts') {
      return new Response(JSON.stringify({ message: 'indisponivel' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('[]', {
      headers: { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' },
    });
  },
);

Deno.test({
  name: 'falha ao apagar as tentativas responde 500 antes de desativar e banir',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const res = await handler(
      new Request('http://edge.local/anonymize-user', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer h.e.s' },
        body: JSON.stringify({ confirm_phrase: 'EXCLUIR MINHA CONTA' }),
      }),
    );
    assertEquals(res.status, 500);
    assertEquals((await res.json()).error, 'login_attempts_wipe_failed');
    assertEquals(calls.filter((c) => c.url.pathname.startsWith('/auth/v1/admin/')).length, 0);
    assertEquals(calls.filter((c) => c.body.includes('is_active')).length, 0);
    assertEquals(calls.filter((c) => c.url.pathname === '/rest/v1/admin_audit_log').length, 1);
  },
});
