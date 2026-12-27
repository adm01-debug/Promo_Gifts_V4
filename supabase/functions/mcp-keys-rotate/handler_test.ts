import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const KEY_ID = '00000000-0000-4000-8000-000000000001';
const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '22222222-2222-4222-8222-222222222222', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/rpc/is_dev') return true;
    if (url.pathname === '/rest/v1/mcp_api_keys') {
      return [{ id: KEY_ID, name: 'n8n', scopes: ['*'], revoked_at: null, key_prefix: 'mcp_a' }];
    }
    return [];
  },
);

const rotacionar = (headers: Record<string, string>) =>
  handler(
    new Request('http://edge.local/mcp-keys-rotate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ source_key_id: KEY_ID }),
    }),
  );
const chavesCriadas = () =>
  calls.filter((c) => c.url.pathname === '/rest/v1/mcp_api_keys' && c.method === 'POST').length;
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  ...opts,
  name: 'mcp-keys-rotate: sem JWT responde 401 unauthenticated e não cria chave',
  fn: async () => {
    const res = await rotacionar({});
    assertEquals([res.status, (await res.json()).error], [401, 'unauthenticated']);
    assertEquals(chavesCriadas(), 0);
  },
});

Deno.test({
  ...opts,
  name: 'mcp-keys-rotate: dev sem confirmação em duas etapas recebe 403 e não cria chave',
  fn: async () => {
    const res = await rotacionar({ Authorization: 'Bearer jwt-stub' });
    assertEquals([res.status, (await res.json()).error], [403, 'step_up_required']);
    assertEquals(chavesCriadas(), 0);
  },
});
