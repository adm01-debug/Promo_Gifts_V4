import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'e2e@example.test' };
const LOGOS = Array.from({ length: 1500 }, (_, i) => ({ name: `${i}.png`, id: `o${i}` }));
// PostgREST devolve a linha do RETURNS TABLE direto no corpo, nao em array.
let rateLimit: Record<string, unknown> | null = { allowed: true, current_count: 1, reset_in_seconds: 60 };

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    E2E_CLEANUP_TOKEN: 'token-stub',
    E2E_CLEANUP_ALLOWED_EMAILS: USER.email,
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url, body }) => {
    if (url.pathname === '/rest/v1/rpc/e2e_cleanup_check_rate_limit') return rateLimit;
    if (url.pathname === '/auth/v1/admin/users') return { users: [USER] };
    if (url.pathname === '/storage/v1/object/list/mockup-assets') {
      const { prefix, offset = 0, limit } = JSON.parse(body);
      return prefix.endsWith('/logos') ? LOGOS.slice(offset, offset + limit) : [];
    }
    if (url.pathname.startsWith('/storage/')) return [];
    if (url.pathname.startsWith('/rest/v1/integration_credentials')) return [];
    return new Response('[]', {
      headers: { 'Content-Type': 'application/json', 'Content-Range': '*/0' },
    });
  },
);

async function limpar(body: Record<string, unknown>) {
  calls.length = 0;
  const res = await handler(
    new Request('http://edge.local/e2e-cleanup', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-e2e-cleanup-token': 'token-stub' },
      body: JSON.stringify({ email: USER.email, ...body }),
    }),
  );
  return { status: res.status, json: await res.json() };
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('limite liberado pela RPC (lista de linhas) deixa a limpeza rodar', async () => {
  const r = await limpar({ dryRun: true });
  assertEquals(r.status, 200, JSON.stringify(r.json));
});

it('limite estourado continua respondendo 429 com o prazo', async () => {
  rateLimit = { allowed: false, current_count: 31, reset_in_seconds: 12 };
  const r = await limpar({ dryRun: true });
  rateLimit = { allowed: true, current_count: 1, reset_in_seconds: 60 };
  assertEquals(r.status, 429);
  assertEquals(r.json.reset_in_seconds, 12);
});

it('lista o armazenamento até o fim e apaga em lotes de 1000', async () => {
  const r = await limpar({ dryRun: false });
  assertEquals(r.json.deleted['storage:mockup-assets'], 1500, JSON.stringify(r.json));
  const lotes = calls
    .filter((c) => c.method === 'DELETE' && c.url.pathname === '/storage/v1/object/mockup-assets')
    .map((c) => JSON.parse(c.body).prefixes.length);
  assertEquals(lotes, [1000, 500]);
});

it('purga total só apaga orçamento marcado com [E2E]', async () => {
  await limpar({ dryRun: false });
  const apagados = calls.filter(
    (c) => c.method === 'DELETE' && c.url.pathname === '/rest/v1/quotes',
  );
  assertEquals(apagados.length, 1);
  assertEquals(apagados[0]?.url.searchParams.get('client_name'), 'like.[E2E]%');
  assertEquals(apagados[0]?.url.searchParams.get('seller_id'), `eq.${USER.id}`);
  assert(calls.every((c) => c.url.pathname !== '/rest/v1/quote_items' || c.method !== 'DELETE'));
});
