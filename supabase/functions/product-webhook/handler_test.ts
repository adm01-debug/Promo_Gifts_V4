import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const SECRET = 'segredo-de-teste';
const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    N8N_PRODUCT_WEBHOOK_SECRET: SECRET,
  },
  ({ method, url }) => {
    if (url.pathname === '/rest/v1/product_sync_logs' && method === 'POST') return { id: 'log-1' };
    return [];
  },
);

async function assinatura(mensagem: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(mensagem));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function enviar(body: string, sig?: string): Promise<Response> {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  return handler(
    new Request('http://edge.local/product-webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-nonce': nonce,
        'x-webhook-signature': sig ?? (await assinatura(`${ts}.${nonce}.${body}`)),
      },
      body,
    }),
  );
}
const escritasEmProdutos = () =>
  calls.filter((c) => c.url.pathname === '/rest/v1/products' && c.method !== 'GET');
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  ...opts,
  name: 'product-webhook: assinatura errada responde 401 sem tocar no banco de produtos',
  fn: async () => {
    const res = await enviar(
      JSON.stringify({ action: 'delete', external_ids: ['A'] }),
      '0'.repeat(64),
    );
    await res.body?.cancel();
    assertEquals(res.status, 401);
    assertEquals(escritasEmProdutos().length, 0);
  },
});

Deno.test({
  ...opts,
  name: 'product-webhook: preço que não é número é recusado (4xx), sem 500 e sem gravar',
  fn: async () => {
    const res = await enviar(
      JSON.stringify({ action: 'upsert', product: { sku: 'A-1', name: 'Caneca', price: 'NaN' } }),
    );
    await res.body?.cancel();
    assertEquals(Math.floor(res.status / 100), 4);
    assertNotEquals(res.status, 401);
    assertEquals(escritasEmProdutos().length, 0);
  },
});

Deno.test({
  ...opts,
  name: 'product-webhook: SQL e HTML no texto são tratados como dado, sem 500',
  fn: async () => {
    const sku = "A'; DROP TABLE products;--";
    const res = await enviar(
      JSON.stringify({
        action: 'upsert',
        product: { sku, name: '<script>alert(1)</script>', price: 1 },
      }),
    );
    await res.body?.cancel();
    assertEquals(res.status, 200);
    // O valor hostil chega ao PostgREST só como parâmetro da URL, escapado.
    const leitura = calls.find((c) => c.url.pathname === '/rest/v1/products' && c.method === 'GET');
    assertEquals([...(leitura?.url.searchParams.keys() ?? [])], ['select', 'sku']);
    assertEquals(leitura?.url.searchParams.get('sku'), `in.(${sku})`);
  },
});
