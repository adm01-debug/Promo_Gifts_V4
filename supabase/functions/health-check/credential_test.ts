import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

let travado = true;
const pendentes: ReadableStreamDefaultController<Uint8Array>[] = [];

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url }) => {
    if (url.pathname !== '/rest/v1/integration_credentials') return [];
    if (travado) {
      return new Response(new ReadableStream({ start: (c) => void pendentes.push(c) }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    // O PostgREST responde lista (mesmo com `.limit(1)`), nunca objeto solto:
    // devolver objeto aqui fazia o cliente ver `data[0]` como undefined e
    // concluir "credencial ausente" com o cofre respondendo normalmente.
    const valor = url.search.includes('URL') ? 'http://externo.stub' : 'chave-stub';
    return [{ secret_value: valor, updated_at: '2026-01-01' }];
  },
);

const { invalidateCredentialCache } = await import('../_shared/credentials.ts');

const consultar = async () => {
  const res = await handler(new Request('http://edge.local/health-check?fresh=1'));
  return await res.json();
};

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('cofre que não responde a tempo conta como falha, não como saudável', async () => {
  const corpo = await consultar();
  assertEquals(corpo.checks.external_db.status, 'unhealthy');
  assertEquals(corpo.status, 'degraded');
});

it('resolvidas as credenciais, o cliente fica guardado depois do prazo', async () => {
  travado = false;
  for (const c of pendentes.splice(0)) {
    c.enqueue(new TextEncoder().encode('[]'));
    c.close();
  }
  await new Promise((r) => setTimeout(r, 100));
  invalidateCredentialCache();

  assertEquals((await consultar()).checks.external_db.status, 'healthy');
  await new Promise((r) => setTimeout(r, 5200));
  invalidateCredentialCache();
  calls.length = 0;

  assertEquals((await consultar()).checks.external_db.status, 'healthy');
  assertEquals(
    calls.filter((c) => c.url.pathname === '/rest/v1/integration_credentials').length,
    0,
  );
});
