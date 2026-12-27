import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  { SUPABASE_URL: 'http://supabase.stub', SUPABASE_SERVICE_ROLE_KEY: 'service-stub' },
  ({ url }) => {
    if (url.pathname.endsWith('/rpc/check_rate_limit')) return { allowed: true };
    if (url.pathname.endsWith('/rpc/check_ip_access')) return null;
    if (url.pathname.endsWith('/inbound_webhook_endpoints')) {
      return [
        {
          id: '11111111-1111-4111-8111-111111111111',
          slug: 'meu-hook',
          source_system: 'origem',
          hmac_secret_ref: 'WEBHOOK_HMAC_TESTE',
          allowed_events: ['order.created'],
          allowed_ips: ['203.0.113.7'],
        },
      ];
    }
    return [];
  },
);

async function chamar(headers: Record<string, string>) {
  const res = await handler(
    new Request('http://edge.local/webhook-inbound?slug=meu-hook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: '{}',
    }),
  );
  return (await res.json()).code;
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('remetente na lista passa mesmo com o proxy interno no fim da cadeia', async () => {
  assertNotEquals(
    await chamar({
      'cf-connecting-ip': '203.0.113.7',
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
    }),
    'ip_not_allowed',
  );
  assertNotEquals(await chamar({ 'x-forwarded-for': '203.0.113.7, 10.0.0.2' }), 'ip_not_allowed');
});

it('remetente fora da lista é recusado', async () => {
  assertEquals(
    await chamar({ 'cf-connecting-ip': '198.51.100.9', 'x-forwarded-for': '203.0.113.7' }),
    'ip_not_allowed',
  );
});
