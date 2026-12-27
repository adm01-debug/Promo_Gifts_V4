import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { loadHandler } from '../_shared/handler-harness.ts';

const SUGESTAO = {
  kit_type: 'montado',
  box_keywords: ['premium'],
  item_keywords: ['garrafa', 'caderno', 'caneta'],
  target_price_brl: { min: 100, max: 200 },
  narrative: 'Kit de boas-vindas.',
  style_tag: 'Executivo sustentável com acabamento premium em kraft',
};

let argumentos = JSON.stringify(SUGESTAO);
let statusDoProvedor = 200;

const { handler, calls } = await loadHandler(
  new URL('./index.ts', import.meta.url).href,
  {
    SUPABASE_URL: 'http://supabase.stub',
    SUPABASE_ANON_KEY: 'anon-stub',
    SUPABASE_SERVICE_ROLE_KEY: 'service-stub',
    LOVABLE_API_KEY: 'chave-stub',
    LOG_CREDENTIAL_RESOLUTION: 'off',
  },
  ({ url }) => {
    if (url.pathname === '/auth/v1/user') {
      return { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated' };
    }
    if (url.pathname === '/rest/v1/user_roles') return [{ role: 'vendedor' }];
    if (url.pathname === '/rest/v1/rpc/check_edge_rate_limit') {
      return [
        { allowed: true, remaining: 9, reset_at: new Date(Date.now() + 60_000).toISOString() },
      ];
    }
    if (url.pathname === '/rest/v1/rpc/acquire_ai_quota')
      return { allowed: true, log_id: 'reserva-1' };
    if (url.hostname === 'ai.gateway.lovable.dev') {
      return new Response(
        JSON.stringify({
          choices: [{ message: { tool_calls: [{ function: { arguments: argumentos } }] } }],
          usage: { prompt_tokens: 12, completion_tokens: 34 },
        }),
        { status: statusDoProvedor, headers: { 'content-type': 'application/json' } },
      );
    }
    return [];
  },
);

async function pedir() {
  calls.length = 0;
  const res = await handler(
    new Request('http://edge.local/kit-ai-builder', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer h.e.s' },
      body: JSON.stringify({ prompt: 'kit de boas-vindas' }),
    }),
  );
  const json = await res.json();
  return {
    status: res.status,
    json,
    escritas: calls
      .filter((c) => c.url.pathname === '/rest/v1/ai_usage_logs' && c.method !== 'GET')
      .map((c) => ({ method: c.method, ...JSON.parse(c.body) })),
    provedor: calls.filter((c) => c.url.hostname === 'ai.gateway.lovable.dev'),
  };
}

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('sucesso fecha a reserva e estilo longo é cortado em vez de virar 502', async () => {
  const r = await pedir();
  assertEquals(r.status, 200, JSON.stringify(r.json));
  assertEquals(
    r.escritas.map((e) => [e.method, e.status]),
    [['PATCH', 'success']],
  );
  assert(r.provedor[0]?.body.includes('"maxLength":40'));
});

it('resposta paga e inválida registra os tokens na mesma linha', async () => {
  argumentos = 'isto não é json';
  const r = await pedir();
  assertEquals(r.status, 502);
  assertEquals(
    r.escritas.map((e) => [e.method, e.status, e.input_tokens, e.output_tokens]),
    [['PATCH', 'error', 12, 34]],
  );
});

it('circuito aberto não cria linha de uso', async () => {
  statusDoProvedor = 500;
  let r = await pedir();
  for (let i = 0; i < 10 && r.provedor.length > 0; i++) r = await pedir();
  assertEquals(r.provedor.length, 0, 'o circuito deveria estar aberto');
  assertEquals(
    r.escritas.map((e) => [e.method, e.status]),
    [['PATCH', 'error']],
  );
});
