/**
 * P0 — Webhooks (Bitrix24, n8n, entrada HMAC) resilientes a falhas upstream.
 *
 * Testa os HANDLERS REAIS das edge functions: cada `index.ts` é importado com
 * um `Deno.serve` capturado e chamado com `Request` reais. Só ficam simulados
 * o que é Deno-only ou externo: auth (`authorize`), credenciais
 * (`resolveCredential`), bot-protection, o cliente Supabase e o `fetch` do
 * upstream (Bitrix / n8n). `fetchWithBreaker`, o circuit breaker, o
 * ssrf-guard e a validação de HMAC/contrato rodam de verdade.
 *
 * Handlers cobertos:
 *   - bitrix-sync        (supabase/functions/bitrix-sync/index.ts)
 *   - sync-quote-bitrix  (supabase/functions/sync-quote-bitrix/index.ts) — o
 *     caminho que cria o deal do orçamento, via webhook do n8n
 *   - webhook-inbound    (supabase/functions/webhook-inbound/index.ts) — HMAC
 *
 * Os antigos `/n8n-trigger` e `/connector-gateway` não existem em
 * supabase/functions/; os casos deles viraram os equivalentes reais acima.
 */
import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type EdgeHandler = (req: Request) => Promise<Response>;

const shared = vi.hoisted(() => ({
  authorize: vi.fn(),
  resolveCredential: vi.fn(),
  botProtection: vi.fn(),
  makeClient: vi.fn(),
  env: {} as Record<string, string | undefined>,
}));

vi.mock('../../supabase/functions/_shared/authorize.ts', () => ({ authorize: shared.authorize }));
vi.mock('../../supabase/functions/_shared/credentials.ts', () => ({
  resolveCredential: shared.resolveCredential,
}));
vi.mock('../../supabase/functions/_shared/bot-protection.ts', () => ({
  runBotProtection: shared.botProtection,
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => shared.makeClient(...args),
}));

// Token do webhook Bitrix fica no PATH da URL — não pode aparecer em resposta.
const BITRIX_TOKEN = 'tok3n-s3cr3to-bitrix';
const BITRIX_URL = `https://bitrix-p0.invalid/rest/42/${BITRIX_TOKEN}`;
const N8N_URL = 'https://n8n-p0.invalid/webhook/quote-to-deal';
const HMAC_SECRET = 'hmac-secret-p0';

const handlers: Record<'bitrix' | 'syncQuote' | 'inbound', EdgeHandler> = {} as never;
const EDGE = '../../supabase/functions';
let getBreaker!: (name: string) => { recordSuccess(): void; getState(): string };
const upstream = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const originalDeno = (globalThis as Record<string, unknown>).Deno;

// No Deno o motivo do AbortSignal.timeout é um DOMException (instanceof Error)
// "Signal timed out."; sob jsdom o DOMException não é instanceof Error, então
// o teste usa um Error com o mesmo name/message.
function timeoutError(): Error {
  return Object.assign(new Error('Signal timed out.'), { name: 'TimeoutError' });
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function post(fn: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`https://edge.local/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

beforeAll(async () => {
  const serve = vi.fn<(h: EdgeHandler) => void>();
  (globalThis as Record<string, unknown>).Deno = {
    serve,
    env: { get: (k: string) => shared.env[k] },
  };
  // Especificador não-literal: o tsc de tests (tsconfig.eslint.json) não entra
  // no código Deno das edges (Deno global, `npm:`), que não tipa sob Node.
  // As edges do Bitrix (`bitrix-sync`, `sync-quote-bitrix`) foram removidas
  // pelo E5 da substituicao do Bitrix24: o que sobra e o webhook-inbound, que
  // tambem e usado pelo nosso barramento. Importar as outras quebraria o teste.
  await import(`${EDGE}/webhook-inbound/index.ts`);
  expect(serve).toHaveBeenCalledTimes(1);
  handlers.inbound = serve.mock.calls[0][0];

  const fetchMod = await import(`${EDGE}/_shared/external-fetch.ts`);
  // Hosts .invalid não resolvem: o ssrf-guard real recebe um IP público fixo.
  fetchMod.__setSsrfResolverForTests(() => Promise.resolve(['93.184.216.34']));
  const breakerMod = await import(`${EDGE}/_shared/circuit-breaker.ts`);
  getBreaker = breakerMod.getBreaker;
});

afterAll(() => {
  (globalThis as Record<string, unknown>).Deno = originalDeno;
});

beforeEach(() => {
  shared.env = {
    SUPABASE_URL: 'https://supabase-p0.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-p0',
  };
  shared.authorize.mockReset().mockResolvedValue({
    ok: true,
    user: { id: 'u-1', email: 'vendedor@promo.test' },
    role: 'supervisor',
  });
  shared.resolveCredential.mockReset().mockImplementation(async (name: string) => ({
    value: name === 'BITRIX24_WEBHOOK_URL' ? BITRIX_URL : N8N_URL,
    source: 'env',
  }));
  shared.botProtection.mockReset().mockResolvedValue({ allowed: true });
  shared.makeClient.mockReset().mockImplementation(() => fakeClient());
  upstream.mockReset();
  quotesStore.clear();
  inboundStore.events.length = 0;
  vi.stubGlobal('fetch', upstream);
  // Os handlers logam erro/aviso nos caminhos de falha; o teste os intercepta.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  getBreaker('bitrix').recordSuccess();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ─── Cliente Supabase em memória ───────────────────────────────────────────
interface InboundEvent {
  id: string;
  endpoint_id: string;
  idempotency_key: string | null;
  payload: unknown;
}

const inboundStore: { events: InboundEvent[] } = { events: [] };

// Estado de sincronizacao do orcamento com o CRM (quotes.synced_*), em memoria.
interface QuoteSyncRow {
  synced_at: string | null;
  synced_to_bitrix: boolean | null;
  bitrix_deal_id: string | null;
  bitrix_quote_id: string | null;
}
const quotesStore = new Map<string, QuoteSyncRow>();

function fakeClient() {
  return {
    rpc: vi.fn(async () => ({ data: null, error: null })),
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        eq: (col: string, val: unknown) => {
          filters[col] = val;
          return query;
        },
        maybeSingle: async () => ({ data: lookup(table, filters), error: null }),
        insert: (row: Omit<InboundEvent, 'id'>) => ({
          select: () => ({
            single: async () => {
              const id = `evt-${inboundStore.events.length + 1}`;
              inboundStore.events.push({ id, ...row });
              return { data: { id }, error: null };
            },
          }),
        }),
        update: (patch: Record<string, unknown>) => {
          const target: Record<string, unknown> = {};
          const updater = {
            isClaim: false,
            eq: (col: string, val: unknown) => {
              target[col] = val;
              return updater;
            },
            // `.or(...)` e exclusivo do claim de idempotencia da edge.
            or: (_expr: string) => {
              updater.isClaim = true;
              return updater;
            },
            apply: () => {
              const id = String(target.id);
              const current = quotesStore.get(id);
              if (!current) return false;
              if (updater.isClaim) {
                const syncedAt = current.synced_at ? Date.parse(current.synced_at) : NaN;
                const withinWindow = Number.isFinite(syncedAt) && Date.now() - syncedAt < 10 * 60_000;
                if (withinWindow) return false;
              }
              quotesStore.set(id, { ...current, ...(patch as Partial<QuoteSyncRow>) });
              return true;
            },
            select: async () => {
              const claimed = updater.apply();
              return { data: claimed ? [{ id: String(target.id) }] : [], error: null };
            },
            then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
              updater.apply();
              return Promise.resolve({ data: null, error: null }).then(resolve, reject);
            },
          };
          return updater;
        },
      };
      return query;
    },
  };
}

function lookup(table: string, filters: Record<string, unknown>): unknown {
  if (table === 'profiles') return { bitrix_id: 7 };
  if (table === 'quotes') return quotesStore.get(String(filters.id)) ?? null;
  if (table === 'inbound_webhook_endpoints' && filters.slug === 'bitrix-deals') {
    return {
      id: 'ep-1',
      slug: 'bitrix-deals',
      source_system: 'bitrix24',
      hmac_secret_ref: 'WEBHOOK_HMAC_BITRIX',
      allowed_events: null,
      allowed_ips: null,
    };
  }
  if (table === 'integration_credentials' && filters.secret_name === 'WEBHOOK_HMAC_BITRIX') {
    return { secret_value: HMAC_SECRET };
  }
  if (table === 'inbound_webhook_events') {
    const hit = inboundStore.events.find(
      (e) => e.endpoint_id === filters.endpoint_id && e.idempotency_key === filters.idempotency_key,
    );
    return hit ? { id: hit.id } : null;
  }
  return null;
}

// ─── bitrix-sync ───────────────────────────────────────────────────────────
describe('P0 — webhook-inbound (handler real, HMAC)', () => {
  const sign = (raw: string, secret = HMAC_SECRET) =>
    `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
  const envelope = {
    event: 'deal.updated',
    occurred_at: '2026-12-01T10:00:00.000Z',
    data: { deal_id: 777 },
    idempotency_key: '6f1c1d8e-2b1a-4c3d-9e8f-0a1b2c3d4e5f',
  };
  const inbound = (raw: string, headers: Record<string, string>) =>
    new Request('https://edge.local/functions/v1/webhook-inbound?slug=bitrix-deals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: raw,
    });

  beforeEach(() => {
    inboundStore.events = [];
  });

  it('assinatura HMAC inválida → 401 invalid_signature e nada é gravado', async () => {
    const raw = JSON.stringify(envelope);

    const res = await handlers.inbound(
      inbound(raw, { 'x-webhook-signature': sign(raw, 'segredo-errado') }),
    );

    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('invalid_signature');
    expect(inboundStore.events).toHaveLength(0);
  });

  it('sem assinatura → 401 e nada é gravado', async () => {
    const res = await handlers.inbound(inbound(JSON.stringify(envelope), {}));

    expect(res.status).toBe(401);
    expect(inboundStore.events).toHaveLength(0);
  });

  it('assinatura válida → 200 e grava 1 evento', async () => {
    const raw = JSON.stringify(envelope);

    const res = await handlers.inbound(inbound(raw, { 'x-webhook-signature': sign(raw) }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ok: true,
      duplicate: false,
      event: 'deal.updated',
      source: 'bitrix24',
    });
    expect(inboundStore.events).toHaveLength(1);
  });

  it('reentrega com o mesmo idempotency_key → 200 duplicate:true, sem 2ª gravação', async () => {
    const raw = JSON.stringify(envelope);
    const first = await handlers.inbound(inbound(raw, { 'x-webhook-signature': sign(raw) }));
    expect((await first.json()).duplicate).toBe(false);

    const second = await handlers.inbound(inbound(raw, { 'x-webhook-signature': sign(raw) }));

    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ duplicate: true, original_event_id: 'evt-1' });
    expect(inboundStore.events).toHaveLength(1);
  });

  it('assinado mas sem campo obrigatório (occurred_at) → 422 e nada é gravado', async () => {
    const { occurred_at: _omit, ...semData } = envelope;
    const raw = JSON.stringify(semData);

    const res = await handlers.inbound(inbound(raw, { 'x-webhook-signature': sign(raw) }));

    expect(res.status).toBe(422);
    expect(inboundStore.events).toHaveLength(0);
  });
});
