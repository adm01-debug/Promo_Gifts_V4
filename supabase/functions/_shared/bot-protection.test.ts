import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

// O cliente do Supabase guarda o `fetch` ao ser criado (uma vez por isolate):
// o dublê precisa estar de pé antes e valer para o arquivo inteiro.
let rpc: Record<string, { _ip?: string; _identifier?: string }> = {};
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const request = new Request(input, init);
  const name = new URL(request.url).pathname.split('/').pop() ?? '';
  rpc[name] = await request.json();
  const data = name === 'check_rate_limit' ? { allowed: true } : null;
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
}) as typeof fetch;

Deno.env.set('SUPABASE_URL', 'http://supabase.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-test');
const { runBotProtection } = await import('./bot-protection.ts');

const HEADERS = {
  'cf-connecting-ip': '203.0.113.9',
  'x-forwarded-for': '203.0.113.9, 99.82.164.10',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130',
};

async function chaves(endpoint: string, customIdentifier?: string) {
  rpc = {};
  const req = new Request('https://edge.test', { headers: HEADERS });
  const res = await runBotProtection(req, { endpoint, customIdentifier }, {});
  assertEquals(res.allowed, true);
  return { lista: rpc.check_ip_access?._ip, limite: rpc.check_rate_limit?._identifier };
}

Deno.test('limite e lista manual usam o IP real', async () => {
  for (const endpoint of ['webhook-inbound', 'external-db-inspect']) {
    assertEquals(await chaves(endpoint), { lista: '203.0.113.9', limite: '203.0.113.9' });
  }
});

Deno.test('endpoint do escritório inteiro não conta pelo IP real', async () => {
  for (const endpoint of ['get-visitor-info', 'image-proxy', 'kit-identity-suggest']) {
    assertEquals(await chaves(endpoint), { lista: '203.0.113.9', limite: '99.82.164.10' });
  }
});

Deno.test('chave por usuário continua valendo', async () => {
  assertEquals((await chaves('expert-chat', 'user:u1')).limite, 'user:u1');
});
