import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const PRODUTO = '22222222-2222-4222-8222-222222222222';

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    DEEPSEEK_API_KEY: 'chave-stub',
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'vendedor' }];
    if (url.pathname === '/rest/v1/rpc/check_edge_rate_limit') {
      return [{ allowed: true, remaining: 9, reset_at: new Date(Date.now() + 60_000).toISOString() }];
    }
    if (url.pathname === '/rest/v1/rpc/acquire_ai_quota') return { allowed: true, log_id: 'reserva-1' };
    if (url.pathname === '/rest/v1/products') {
      return [{ id: PRODUTO, name: 'Caneca', is_active: true, is_deleted: false, ai_version: 0 }];
    }
    if (url.pathname === '/rest/v1/rpc/fn_get_product_ai_context') return { product_id: PRODUTO };
    if (url.pathname === '/rest/v1/ai_enrichment_queue') return [{ id: 'fila-1', status: 'pending' }];
    if (url.pathname === '/rest/v1/rpc/fn_save_ai_enrichment_results') return { new_version: 1 };
    if (url.hostname === 'api.deepseek.com') {
      return {
        choices: [{ message: { content: '{"ai_title":"Caneca"}' } }],
        usage: { prompt_tokens: 11, completion_tokens: 5 },
      };
    }
    return [];
  },
);

Deno.test({
  name: 'o resultado fecha a linha reservada pela cota',
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const res = await handler(
      new Request('http://edge.local/word-magic', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer h.e.s' },
        body: JSON.stringify({ product_id: PRODUTO }),
      }),
    );
    assertEquals(res.status, 200, await res.clone().text());
    await res.body?.cancel();
    const escritas = calls.filter(
      (c) => c.url.pathname === '/rest/v1/ai_usage_logs' && c.method !== 'GET',
    );
    assertEquals(escritas.map((c) => [c.method, c.url.searchParams.get('id')]), [['PATCH', 'eq.reserva-1']]);
  },
});
