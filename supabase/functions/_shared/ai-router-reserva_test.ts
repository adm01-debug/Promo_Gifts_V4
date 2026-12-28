import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { callAiForFunction, clearRouterCache } from './ai-router/index.ts';

let primario = 'deepseek-v4-flash';
let statusDoProvedor = 200;
const chamadas: { method: string; url: URL; body: string }[] = [];

Deno.env.set('SUPABASE_URL', 'https://oficial.invalid');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'teste');
Deno.env.set('LOG_CREDENTIAL_RESOLUTION', 'off');

function responder(url: URL): unknown {
  if (url.pathname === '/rest/v1/v_ai_function_routing_effective') {
    return [
      {
        routing_id: 'r1',
        required_capabilities: {},
        request_overrides: {},
        primary_model_id: 'm1',
        primary_model: primario,
        primary_capabilities: {},
        primary_provider_slug: 'prov',
        primary_active: true,
        primary_provider_active: true,
        fallbacks: [],
      },
    ];
  }
  if (url.pathname === '/rest/v1/ai_models') return [{ provider_id: 'p1' }];
  if (url.pathname === '/rest/v1/ai_providers') {
    return [
      {
        id: 'p1',
        slug: 'prov',
        api_base_url: 'https://provedor.invalid',
        api_format: 'openai_compatible',
        auth_header: 'Authorization',
        auth_format: 'Bearer {key}',
        secret_name: 'CHAVE_TESTE',
        timeout_ms: 2000,
        metadata: {},
      },
    ];
  }
  if (url.pathname === '/rest/v1/integration_credentials') {
    return [{ secret_value: 'chave-stub', updated_at: '2026-01-01' }];
  }
  if (url.pathname === '/rest/v1/rpc/acquire_ai_quota')
    return { allowed: true, log_id: 'reserva-1' };
  if (url.host === 'provedor.invalid') {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 7, completion_tokens: 3 },
      }),
      { status: statusDoProvedor, headers: { 'content-type': 'application/json' } },
    );
  }
  return [];
}

async function chamar(functionName: string) {
  chamadas.length = 0;
  clearRouterCache();
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const call = { method: req.method, url: new URL(req.url), body: await req.text() };
    chamadas.push(call);
    const out = responder(call.url);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
  };
  try {
    const r = await callAiForFunction({
      functionName,
      userId: 'u1',
      request: { messages: [{ role: 'user', content: 'oi' }] },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    return r;
  } finally {
    globalThis.fetch = original;
  }
}

const escritasDeUso = () =>
  chamadas.filter((c) => c.url.pathname === '/rest/v1/ai_usage_logs' && c.method !== 'GET');

function it(name: string, fn: () => Promise<void>) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });
}

it('sucesso fecha a linha reservada em vez de criar outra', async () => {
  primario = 'deepseek-v4-flash';
  statusDoProvedor = 200;
  await chamar('assistente');
  const escritas = escritasDeUso();
  assertEquals(
    escritas.map((c) => c.method),
    ['PATCH'],
  );
  assertEquals(escritas[0]?.url.searchParams.get('id'), 'eq.reserva-1');
  const linha = JSON.parse(escritas[0]?.body ?? '{}');
  assertEquals(
    [linha.status, linha.model, linha.total_tokens],
    ['success', 'prov/deepseek-v4-flash', 10],
  );
});

it('falha do provedor também fecha a reserva, como erro', async () => {
  statusDoProvedor = 500;
  await assertRejects(() => chamar('assistente'));
  const escritas = escritasDeUso();
  assertEquals(
    escritas.map((c) => c.method),
    ['PATCH'],
  );
  assertEquals(JSON.parse(escritas[0]?.body ?? '{}').status, 'error');
});

it('provedor sem saldo fica registrado com o status 402', async () => {
  statusDoProvedor = 402;
  await assertRejects(() => chamar('assistente'));
  const linha = JSON.parse(escritasDeUso()[0]?.body ?? '{}');
  assert(linha.error_message.includes('HTTP 402'), linha.error_message);
});

it('modelo fora da família da função não reserva cota nem chama o provedor', async () => {
  primario = 'gemini-2.5-flash';
  statusDoProvedor = 200;
  await assertRejects(() => chamar('mockup-assistant'), Error, 'Nenhum modelo satisfaz');
  assertEquals(chamadas.filter((c) => c.url.host === 'provedor.invalid').length, 0);
  assertEquals(chamadas.filter((c) => c.url.pathname.endsWith('/acquire_ai_quota')).length, 0);
});

it('DeepSeek Flash segue liberado para o assistente de mockup', async () => {
  primario = 'deepseek-v4-flash';
  statusDoProvedor = 200;
  assertEquals((await chamar('mockup-assistant')).used_model_name, 'deepseek-v4-flash');
});
