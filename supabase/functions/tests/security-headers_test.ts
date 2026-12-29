// Cabeçalhos de segurança das respostas: exercitados no handler REAL de
// `health-check`, sem rede nem banco (o teste de integração original precisa de
// um Supabase local no ar e por isso nunca roda na CI).
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler } from './_handler-local.ts';

const { handler } = await carregarHandler('../health-check/index.ts', {});
const resp = await handler(new Request('https://projeto-de-teste.invalid/functions/v1/health-check'));

Deno.test('resposta carrega os cabeçalhos de segurança', async () => {
  await resp.body?.cancel();
  assertEquals(resp.headers.get('x-content-type-options'), 'nosniff');
  assertEquals(resp.headers.get('x-frame-options'), 'DENY');
  assert(resp.headers.get('strict-transport-security')?.includes('max-age='));
  assert(resp.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
  assert(resp.headers.get('content-security-policy')?.includes('strict-dynamic'));
});

Deno.test('preflight responde com os mesmos cabeçalhos', async () => {
  const preflight = await handler(
    new Request('https://projeto-de-teste.invalid/functions/v1/health-check', {
      method: 'OPTIONS',
      headers: { origin: 'https://promobrindes.com.br', 'access-control-request-method': 'GET' },
    }),
  );
  await preflight.body?.cancel();
  assert(preflight.status >= 200 && preflight.status < 300, `status ${preflight.status}`);
  assertEquals(preflight.headers.get('x-content-type-options'), 'nosniff');
});
