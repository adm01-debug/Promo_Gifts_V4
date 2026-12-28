import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

let vinculados: { crm_seller_id: number }[] = [];
let falhaNaLista = false;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    EXTERNAL_CRM_URL: 'http://crm.stub',
    EXTERNAL_CRM_SERVICE_ROLE_KEY: 'crm-stub',
    EXTERNAL_CRM_ANON_KEY: 'crm-anon-stub',
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', email: 'ana@example.test', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'vendedor' }];
    if (url.pathname === '/rest/v1/rpc/check_edge_rate_limit') {
      return [{ allowed: true, remaining: 9, reset_at: new Date(Date.now() + 60_000).toISOString() }];
    }
    if (url.pathname === '/rest/v1/rpc/check_rate_limit') return { allowed: true };
    if (url.pathname === '/rest/v1/crm_seller_identity_links') return vinculados;
    if (url.host === 'crm.stub' && url.pathname === '/rest/v1/users') {
      return [{ id: 7, email: 'Ana@Example.test' }];
    }
    if (url.host === 'crm.stub' && url.pathname === '/rest/v1/companies' && falhaNaLista) {
      return json({ message: 'boom', code: '42P01' }, 400);
    }
    return [];
  },
);

async function consultar(table: string) {
  calls.length = 0;
  const res = await handler(
    new Request('http://edge.local/crm-db-bridge', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: 'Bearer h.e.s',
        Origin: 'https://promogifts.com.br',
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) teste',
      },
      body: JSON.stringify({ operation: 'select', table }),
    }),
  );
  return { res, json: await res.json() };
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('fornecedores não exigem vínculo de vendedor', async () => {
  const { res, json: corpo } = await consultar('suppliers');
  assertEquals(res.status, 200, JSON.stringify(corpo));
  assert(!calls.some((c) => c.url.pathname === '/rest/v1/crm_seller_identity_links'));
});

it('e-mail com maiúsculas no CRM cria o vínculo do vendedor', async () => {
  const { res, json: corpo } = await consultar('companies');
  assertEquals(res.status, 200, JSON.stringify(corpo));
  const busca = calls.find((c) => c.url.host === 'crm.stub' && c.url.pathname === '/rest/v1/users');
  assert(busca?.url.searchParams.get('email')?.startsWith('ilike.'), busca?.url.search);
  assert(calls.some((c) => c.method === 'POST' && c.body.includes('"crm_seller_id":7')));
});

it('erro do CRM chega ao navegador com CORS e identificador', async () => {
  falhaNaLista = true;
  vinculados = [];
  const { res, json: corpo } = await consultar('companies');
  falhaNaLista = false;
  assert(res.status >= 400, String(res.status));
  assertEquals(res.headers.get('access-control-allow-origin'), 'https://promogifts.com.br');
  assert(corpo.request_id, JSON.stringify(corpo));
});

it('ping responde a qualquer usuário autenticado; diagnóstico segue restrito', async () => {
  const ping = async (op: string) => {
    const res = await handler(
      new Request(`http://edge.local/crm-db-bridge?op=${op}`, {
        headers: { Authorization: 'Bearer h.e.s' },
      }),
    );
    await res.body?.cancel();
    return res.status;
  };
  assertEquals(await ping('ping'), 200);
  assertEquals(await ping('diag'), 403);
});
