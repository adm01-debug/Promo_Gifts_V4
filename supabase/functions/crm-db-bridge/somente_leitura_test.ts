// E696: o cadastro é do Singu. Handler real, supabase-js real e rede falsa (fetch stub):
// toda escrita é recusada sem nenhuma chamada ao CRM; a leitura segue igual.
import { assertEquals } from 'jsr:@std/assert@1';
import { CRM_TABLES } from './query-policy.ts';

const CRM = 'http://crm.local';
const ROW = { id: '33333333-3333-4333-8333-333333333333', razao_social: 'Empresa Fictícia' };
let ROLE = 'admin';
const crmCalls: { method: string; url: string }[] = [];

Deno.env.set('SUPABASE_URL', 'http://app.local');
Deno.env.set('SUPABASE_ANON_KEY', 'anon');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'svc');
Deno.env.set('EXTERNAL_CRM_URL', CRM);
Deno.env.set('EXTERNAL_CRM_SERVICE_ROLE_KEY', 'crmsvc');
Deno.env.set('LOG_CREDENTIAL_RESOLUTION', 'off');

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });

globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (new URL(url).origin === new URL(CRM).origin) {
    crmCalls.push({ method: init?.method ?? 'GET', url });
    return json([ROW]);
  }
  if (url.includes('/auth/v1/user')) {
    return json({ id: '11111111-1111-4111-8111-111111111111', email: 'pessoa@example.test' });
  }
  if (url.includes('/rest/v1/user_roles')) return json([{ role: ROLE }]);
  if (url.includes('/rpc/check_ip_access')) return json('allow');
  if (url.includes('/rpc/check_rate_limit')) return json({ allowed: true });
  return json([]);
}) as typeof fetch;

let handler!: (req: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => {
  handler = h;
  return {} as unknown;
};
await import('./index.ts');

// Token com segundo fator: a recusa não pode depender da falta de MFA.
const TOKEN = `x.${btoa(JSON.stringify({ aal: 'aal2' }))}.y`;

async function call(body: unknown, token: string | null = TOKEN) {
  crmCalls.length = 0;
  const res = await handler(
    new Request('http://fn.local/crm-db-bridge', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json(), calls: [...crmCalls] };
}

const ROLES = ['dev', 'admin', 'supervisor', 'manager', 'coordenador', 'vendedor', 'agente'];

Deno.test(
  'inserir, alterar e apagar são recusados para todo papel e tabela, sem tocar no CRM',
  async () => {
    for (const role of ROLES) {
      ROLE = role;
      for (const table of CRM_TABLES) {
        for (const operation of ['insert', 'update', 'delete']) {
          const r = await call({ operation, table, id: ROW.id, data: { razao_social: 'x' } });
          assertEquals(r.status, 403, `${role}/${operation}/${table}: ${JSON.stringify(r.body)}`);
          assertEquals(r.body.error, 'crm_read_only');
          assertEquals(r.calls, [], `${role}/${operation}/${table}`);
        }
      }
    }
  },
);

Deno.test('outras formas de escrita e pedido sem login não chegam ao CRM', async () => {
  ROLE = 'admin';
  for (const body of [
    { operation: 'upsert', table: 'companies', data: {} },
    { operation: 'rpc', table: 'companies' },
    { operation: 'batch', queries: [{ table: 'companies', operation: 'delete' }] },
  ]) {
    const r = await call(body);
    assertEquals(r.status, 422, JSON.stringify(r.body));
    assertEquals(r.calls, []);
  }
  const semLogin = await call({ operation: 'delete', table: 'companies', id: ROW.id }, null);
  assertEquals(semLogin.status, 401);
  assertEquals(semLogin.calls, []);
});

Deno.test('select, search e batch continuam lendo, só com GET', async () => {
  ROLE = 'admin';
  const select = await call({ operation: 'select', table: 'companies' });
  const search = await call({
    operation: 'search',
    table: 'companies',
    search: { column: 'razao_social', term: 'a' },
  });
  const batch = await call({ operation: 'batch', queries: [{ table: 'companies' }] });

  for (const r of [select, search, batch]) {
    assertEquals(r.status, 200, JSON.stringify(r.body));
    assertEquals(
      r.calls.map((c) => c.method),
      ['GET'],
    );
  }
  assertEquals(select.body.data, [ROW]);
  assertEquals(search.body.data, [ROW]);
  assertEquals(batch.body.results[0].data.records, [ROW]);
});
