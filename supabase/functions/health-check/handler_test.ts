import { assertEquals, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  { SUPABASE_URL: 'http://supabase.stub', SUPABASE_SERVICE_ROLE_KEY: 'service-stub' },
  ({ url }) => {
    if (url.pathname === '/rest/v1/profiles') {
      return new Response(JSON.stringify({ message: 'permission denied for table profiles' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return [];
  },
);

Deno.test({
  name: 'health-check: endpoint público não devolve a mensagem do banco',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const res = await handler(new Request('http://edge.local/health-check?fresh=1'));
    const corpo = await res.text();
    assertFalse(corpo.includes('permission denied'), corpo);
    assertEquals(JSON.parse(corpo).checks.database.error, 'check_failed');
  },
});
