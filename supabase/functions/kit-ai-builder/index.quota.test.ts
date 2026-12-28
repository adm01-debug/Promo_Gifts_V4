/**
 * Teto de gasto da IA de montagem de kit.
 *
 * Exercita o handler REAL (capturado do `Deno.serve` de index.ts) com as
 * fronteiras de rede/DB mockadas. Prova:
 *   1. cota esgotada devolve 429 e nao toca o provedor;
 *   2. a reserva usa a funcao e o modelo desta edge (acquire_ai_quota);
 *   3. com cota liberada a chamada segue para o gateway.
 *
 * Entra na suite pelo shim `tests/edge-functions/kit-ai-builder.quota.test.ts`
 * (`supabase/functions/**` nao esta no include do vitest.config.ts).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  userId: 'user-kit',
  quota: { allowed: true, used: 1, limit: 50, remaining: 49 } as Record<string, unknown>,
  quotaCalls: [] as Array<Record<string, unknown>>,
  usage: [] as Array<Record<string, unknown>>,
  providerCalls: [] as Array<{ url: string }>,
  providerStatus: 200,
  providerBody: '',
  served: null as null | ((req: Request) => Promise<Response>),
}));

vi.mock('../_shared/auth.ts', () => ({
  authenticateRequest: async () => ({
    userId: h.userId,
    userRole: 'vendedor',
    userRoles: ['vendedor'],
    localServiceClient: {},
  }),
  requireRole: () => undefined,
  authErrorResponse: () => new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
}));

vi.mock('../_shared/contracts/index.ts', () => ({
  parseContract: async () => ({
    ok: true,
    data: { prompt: 'kit de onboarding para 20 pessoas' },
    responseHeaders: {},
  }),
}));

vi.mock('../_shared/ai-credentials.ts', () => ({
  resolveAiApiKey: async () => ({ apiKey: 'gateway-key-test', source: 'test' }),
  aiNotConfiguredResponse: () =>
    new Response(JSON.stringify({ error: 'not configured' }), { status: 503 }),
}));

vi.mock('../_shared/external-fetch.ts', () => ({
  fetchWithBreaker: async (_service: string, url: string) => {
    h.providerCalls.push({ url });
    return new Response(h.providerBody, { status: h.providerStatus });
  },
  CircuitOpenError: class CircuitOpenError extends Error {
    service = 'lovable-ai';
  },
  circuitOpenResponse: () => new Response('{}', { status: 503 }),
}));

vi.mock('../_shared/ai-usage.ts', () => ({
  acquireAiQuota: async (userId: string, functionName: string, model: string) => {
    h.quotaCalls.push({ userId, functionName, model });
    return h.quota;
  },
  finishAiUsage: async (_logId: string | undefined, params: Record<string, unknown>) => {
    h.usage.push(params);
  },
  extractTokensFromResponse: () => ({ input: 12, output: 34 }),
}));

// O runner Node nao tem `Deno`: stub do `serve` (captura o handler).
(globalThis as unknown as { Deno: unknown }).Deno = {
  serve: (fn: (req: Request) => Promise<Response>) => {
    h.served = fn;
    return {};
  },
  env: { get: () => 'test' },
};

await import('./index.ts');

const SUGGESTION = {
  kit_type: 'montado',
  box_keywords: ['premium', 'kraft'],
  item_keywords: ['garrafa termica', 'caderno', 'caneta metal'],
  target_price_brl: { min: 120, max: 200 },
  narrative: 'Kit de boas-vindas com itens de uso diario.',
  title: 'Kit Onboarding',
  description: 'Kit de boas-vindas.',
  style_tag: 'Executivo',
};

const PROVIDER_OK = JSON.stringify({
  choices: [
    {
      message: {
        tool_calls: [{ function: { arguments: JSON.stringify(SUGGESTION) } }],
      },
    },
  ],
  usage: { prompt_tokens: 12, completion_tokens: 34 },
});

function call(): Promise<Response> {
  if (!h.served) throw new Error('handler nao registrado via Deno.serve');
  return h.served(
    new Request('https://edge.test/functions/v1/kit-ai-builder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test.jwt' },
      body: JSON.stringify({ prompt: 'kit de onboarding para 20 pessoas' }),
    }),
  );
}

beforeEach(() => {
  h.quotaCalls.length = 0;
  h.providerCalls.length = 0;
  h.usage.length = 0;
  h.quota = { allowed: true, used: 1, limit: 50, remaining: 49 };
  h.providerStatus = 200;
  h.providerBody = PROVIDER_OK;
});

describe('kit-ai-builder - teto de uso de IA', () => {
  it('cota esgotada devolve 429 sem chamar o provedor', async () => {
    h.quota = { allowed: false, used: 50, limit: 50, remaining: 0, reason: 'quota_exceeded' };
    const res = await call();
    expect(res.status).toBe(429);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.reason).toBe('quota_exceeded');
    expect(h.providerCalls).toHaveLength(0);
    expect(h.usage.some((u) => String(u.errorMessage).startsWith('quota_exceeded'))).toBe(true);
  });

  it('reserva a cota na funcao e no modelo desta edge', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(h.quotaCalls).toEqual([
      { userId: h.userId, functionName: 'kit-ai-builder', model: 'google/gemini-2.5-flash' },
    ]);
    expect(h.providerCalls).toHaveLength(1);
  });
});
