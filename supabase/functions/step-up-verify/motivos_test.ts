import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

let erroDaRpc = '';
let semLinha = false;
const chamadas: string[] = [];
const falhaDaRpc = () =>
  new Response(JSON.stringify({ message: erroDaRpc }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });

const { handler } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/rpc/is_dev') return true;
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      chamadas.push(url.pathname.split('/').pop() ?? '');
      return semLinha ? [] : falhaDaRpc();
    }
    return [];
  },
);

async function chamar(body: Record<string, unknown>) {
  const res = await handler(
    new Request('http://edge.local/step-up-verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer h.e.s' },
      body: JSON.stringify(body),
    }),
  );
  return [res.status, (await res.json()).error];
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

const pedir = () => chamar({ step: 'request', action: 'promote_dev' });
const conferir = () =>
  chamar({
    step: 'verify_otp',
    challenge_id: '33333333-3333-4333-8333-333333333333',
    otp: '123456',
  });

it('só o limite de pedidos responde 429; falha interna responde 500', async () => {
  erroDaRpc = 'rate_limited: too many step-up requests';
  assertEquals(await pedir(), [429, 'rate_limit_exceeded']);
  erroDaRpc = 'deadlock detected';
  assertEquals(await pedir(), [500, 'challenge_failed']);
});

it('código errado, desafio vencido e tentativas esgotadas têm motivos diferentes', async () => {
  erroDaRpc = 'invalid_otp';
  assertEquals(await conferir(), [400, 'otp_invalid']);
  erroDaRpc = 'invalid_or_expired_challenge';
  assertEquals(await conferir(), [400, 'challenge_expired']);
  erroDaRpc = 'max_attempts_exceeded';
  assertEquals(await conferir(), [400, 'max_attempts']);
});

it('código errado que volta sem linha responde otp_invalid', async () => {
  semLinha = true;
  assertEquals(await conferir(), [400, 'otp_invalid']);
  semLinha = false;
});

it('o código é pedido pela função do servidor', async () => {
  chamadas.length = 0;
  await pedir();
  // `request_step_up_challenge` é a RPC publicada em
  // 20261209000001_step_up_fecha_escrita_direta.sql (a versão `_for` não existe).
  assertEquals(chamadas, ['request_step_up_challenge']);
});
