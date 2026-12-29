import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const HOOK = '22222222-2222-4222-8222-222222222222';
let destino = 'https://93.184.216.34/entrada';

const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    WEBHOOK_DISPATCHER_SECRET: 'segredo-stub',
  },
  ({ url }) => {
    if (url.hostname === '93.184.216.34') return new Response('ok', { status: 200 });
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'supervisor' }];
    if (url.pathname === '/rest/v1/outbound_webhooks') {
      return [{ id: HOOK, name: 'teste', url: destino, secret_ref: null }];
    }
    // Guard do segredo: o dispatcher resolve por getCredential (BD-first, env depois).
    // O mock devolve a linha como o PostgREST devolveria em maybeSingle().
    if (url.pathname === '/rest/v1/integration_credentials') {
      return { secret_value: 'segredo-stub' };
    }
    // Só o host do fixture está liberado para webhooks de saída; os demais não.
    if (url.pathname === '/rest/v1/outbound_webhook_allowed_hosts') {
      return url.search.includes('93.184.216.34') ? { mode: 'enforce' } : null;
    }
    return [];
  },
);

async function testar() {
  const linhas: Record<string, unknown>[] = [];
  const { log, error } = console;
  const guardar = (linha: unknown) => {
    if (typeof linha === 'string' && linha.startsWith('{')) linhas.push(JSON.parse(linha));
  };
  console.log = guardar;
  console.error = guardar;
  console.info = guardar;
  console.warn = guardar;
  console.debug = guardar;
  try {
    const res = await handler(
      new Request('http://edge.local/webhook-dispatcher', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: 'Bearer h.e.s',
          // Modo B: o disparo de teste passa pelo guard do segredo do dispatcher.
          'x-dispatcher-secret': 'segredo-stub',
        },
        body: JSON.stringify({ event: 'quote.created', test_mode: true, test_webhook_id: HOOK }),
      }),
    );
    await res.body?.cancel();
    return { status: res.status, linhas: linhas.filter((l) => l.test_mode === true) };
  } finally {
    console.log = log;
    console.error = error;
  }
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('o teste entregue deixa registro com o webhook e o evento', async () => {
  const r = await testar();
  assertEquals(r.status, 200);
  assertEquals(
    r.linhas.map((l) => [l.webhook_id, l.event, l.success]),
    [[HOOK, 'quote.created', true]],
  );
});

it('o destino bloqueado também identifica o webhook e o evento', async () => {
  destino = 'https://destino-nao-liberado.example/entrada';
  const r = await testar();
  assertEquals(r.status, 403);
  assertEquals(
    r.linhas.map((l) => [l.webhook_id, l.event]),
    [[HOOK, 'quote.created']],
  );
});
