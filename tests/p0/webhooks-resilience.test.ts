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
  await import(`${EDGE}/bitrix-sync/index.ts`);
  await import(`${EDGE}/sync-quote-bitrix/index.ts`);
  await import(`${EDGE}/webhook-inbound/index.ts`);
  expect(serve).toHaveBeenCalledTimes(3);
  handlers.bitrix = serve.mock.calls[0][0];
  handlers.syncQuote = serve.mock.calls[1][0];
  handlers.inbound = serve.mock.calls[2][0];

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
describe('P0 — bitrix-sync (handler real)', () => {
  it('create_deal: repassa ao crm.deal.add e devolve o ID criado no Bitrix (200)', async () => {
    upstream.mockResolvedValue(json(200, { result: 12345 }));
    const deal = { TITLE: 'Orçamento ORC-1', COMPANY_ID: 10 };

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'create_deal', data: { deal } }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { result: 12345 } });
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe(`${BITRIX_URL}/crm.deal.add`);
    expect(JSON.parse(String(init?.body))).toEqual({ fields: deal });
  });

  it('payload sem campo obrigatório (action) → 400 "Invalid request", sem chamar o Bitrix', async () => {
    const res = await handlers.bitrix(post('bitrix-sync', { data: {} }));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Invalid request');
    expect(body.details).toHaveProperty('action');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('Bitrix 502 → tentativas com backoff + jitter e erro JSON controlado (500) sem vazar o token', async () => {
    upstream.mockResolvedValue(json(502, { error: 'Bad Gateway', echo: BITRIX_URL }));

    const res = await handlers.bitrix(
      post('bitrix-sync', { action: 'create_deal', data: { deal: { TITLE: 'x' } } }),
    );

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'Bitrix24 API error: 502' });
    expect(text).not.toContain(BITRIX_TOKEN);
    // P0 #41: 3 tentativas contra 5xx transiente (_shared/external-fetch.ts).
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('Bitrix 502 passageiro → 2ª tentativa devolve 200 e o deal é criado', async () => {
    upstream
      .mockResolvedValueOnce(json(502, { error: 'Bad Gateway' }))
      .mockResolvedValueOnce(json(200, { result: 999 }));

    const res = await handlers.bitrix(
      post('bitrix-sync', { action: 'create_deal', data: { deal: { TITLE: 'x' } } }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { result: 999 } });
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('Bitrix 400 não é repetido — erro de pedido não é transiente', async () => {
    upstream.mockResolvedValue(json(400, { error: 'bad request' }));

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'create_deal', data: { deal: { TITLE: 'x' } } }));

    expect(res.status).toBe(500);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('Bitrix 401 → resposta não expõe o token do webhook', async () => {
    upstream.mockResolvedValue(json(401, { error: 'invalid_token', url: BITRIX_URL }));

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'get_deals' }));

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain(BITRIX_TOKEN);
    expect(text).not.toMatch(/rest\/42/);
  });

  it('timeout: fetch abortado pelo AbortSignal.timeout de 10s → erro JSON controlado (500)', async () => {
    const timeouts: number[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      timeouts.push(ms);
      return AbortSignal.abort(timeoutError());
    });
    upstream.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          if (init?.signal?.aborted) reject(init.signal.reason);
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'get_deals' }));

    // Um signal novo por tentativa (sinal já abortado não é reaproveitável).
    expect(timeouts).toEqual([10_000, 10_000, 10_000]);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Signal timed out.' });
    expect(upstream).toHaveBeenCalledTimes(3);
  });

  it('circuit breaker: 5 respostas 5xx abrem o circuito; a 6ª responde 503 + Retry-After sem tocar no Bitrix', async () => {
    upstream.mockImplementation(async () => json(503, { error: 'down' }));
    for (let i = 0; i < 5; i += 1) {
      const res = await handlers.bitrix(post('bitrix-sync', { action: 'get_deals' }));
      expect(res.status).toBe(500);
    }
    // O breaker conta a chamada lógica: 5 jobs × 3 tentativas = 15 fetches.
    expect(upstream).toHaveBeenCalledTimes(15);
    expect(getBreaker('bitrix').getState()).toBe('OPEN');

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'get_deals' }));

    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('5');
    expect(await res.json()).toEqual({
      error: 'Service temporarily unavailable',
      service: 'bitrix',
      retry_after_seconds: 5,
    });
    expect(upstream).toHaveBeenCalledTimes(15);
  });

  // CORRIGIDO (2026-12-02): `InsecureUrlError` nao carrega mais a URL na
  // mensagem (`_shared/external-fetch.ts`) — a URL de webhook Bitrix24 tem o
  // token no proprio caminho e 10 edges devolvem `err.message` no corpo do erro.
  // bitrix-sync ainda redige a URL de qualquer mensagem antes de responder
  // (cinto e suspensorio, para mensagem vinda de upstream ou de biblioteca).
  it('credencial http:// nao vaza o token do webhook na resposta', async () => {
    shared.resolveCredential.mockResolvedValue({
      value: BITRIX_URL.replace('https://', 'http://'),
      source: 'db',
    });

    const res = await handlers.bitrix(post('bitrix-sync', { action: 'get_deals' }));

    expect(await res.text()).not.toContain(BITRIX_TOKEN);
  });

  // CORRIGIDO (2026-12-02): campo obrigatorio ausente lanca `BitrixRequestError`
  // e o catch devolve 400 com a mensagem (controlada por nos). Antes caia no
  // catch generico e virava 500, indistinguivel de falha de infraestrutura.
  it('create_deal sem data.deal responde 400', async () => {
    const res = await handlers.bitrix(post('bitrix-sync', { action: 'create_deal', data: {} }));

    expect(res.status).toBe(400);
  });

  // CORRIGIDO (2026-12-17): o todo acima afirmava que "não existe retry_queue
  // nem fila no repo". É falso. `public.webhook_outbox` existe em produção
  // (medido em doufsxqlfjyuvxuezpln) com attempts, max_attempts,
  // next_attempt_at, error_message e sent_at, e
  // `public.fn_process_webhook_outbox_batch` aplica backoff 2^n (n<=5) e
  // promove a 'dead_letter' ao esgotar max_attempts.
  //
  // A regra da fila é SQL, não este handler — testá-la aqui exigiria um
  // Postgres neste arquivo. Ela passou a ser provada em
  // `tests/sql/webhook-outbox-retry.sql` (6 cenários, rodado contra produção
  // em transação com ROLLBACK: "SUITE webhook_outbox OK: 6 cenarios").
});

// ─── sync-quote-bitrix (orçamento → deal via n8n) ─────────────────────────
describe('P0 — sync-quote-bitrix (handler real, cria o deal via n8n)', () => {
  const validQuote = {
    quote: { id: 'q-1', quote_number: 'ORC-0001', total: 300 },
    proposalData: {
      total: 300,
      items: [{ bitrix_product_id: 99, product_name: 'Caneca', quantity: 3, unitPrice: 100 }],
    },
    bitrixCompanyId: '555',
  };

  it('200: envia quote_id, company_id, seller_id e produtos ao n8n e repassa o result', async () => {
    upstream.mockResolvedValue(json(200, { deal_id: 777 }));

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, result: { deal_id: 777 } });
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe(N8N_URL);
    expect(JSON.parse(String(init?.body))).toMatchObject({
      quote_id: 'q-1',
      quote_number: 'ORC-0001',
      company_id: 555,
      seller_id: 7,
      products: [{ offer_id: 99, quantity: 3, unit_price: 100 }],
      total: 300,
    });
  });

  it('payload inválido (sellerEmail não é e-mail) → 400 "Validation failed", sem chamar o n8n', async () => {
    const res = await handlers.syncQuote(
      post('sync-quote-bitrix', { ...validQuote, sellerEmail: 'nao-e-email' }),
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
    expect(body.details).toHaveProperty('sellerEmail');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('sem bitrixCompanyId → 422, sem chamar o n8n', async () => {
    const { bitrixCompanyId: _omit, ...semEmpresa } = validQuote;

    const res = await handlers.syncQuote(post('sync-quote-bitrix', semEmpresa));

    expect(res.status).toBe(422);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('n8n 500 → 502 com upstream_status, sem derrubar a edge', async () => {
    upstream.mockResolvedValue(json(500, { message: 'workflow crashed' }));

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: 'Webhook do n8n retornou erro 500.',
      upstream_status: 500,
    });
  });

  it('falha de rede/timeout no n8n → 502 controlado', async () => {
    upstream.mockRejectedValue(timeoutError());

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe(
      'Não foi possível contatar o webhook do n8n (upstream inacessível).',
    );
  });

  it('webhook do n8n não configurado → 503, sem chamar upstream', async () => {
    shared.resolveCredential.mockResolvedValue({ value: null, source: 'none' });

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  function seedQuoteSync(row: Partial<QuoteSyncRow> = {}) {
    quotesStore.set('q-1', {
      synced_at: null,
      synced_to_bitrix: null,
      bitrix_deal_id: null,
      bitrix_quote_id: null,
      ...row,
    });
  }

  it('idempotencia: 2o envio dentro de 10 min nao cria outro deal (deduplicated, sem n8n)', async () => {
    seedQuoteSync({
      synced_at: new Date().toISOString(),
      synced_to_bitrix: true,
      bitrix_quote_id: 'ORC-BX-1',
      bitrix_deal_id: '777',
    });

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      deduplicated: true,
      result: { quote_id: 'ORC-BX-1', deal_id: '777', synced_at: expect.any(String) },
    });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('envio novo grava synced_to_bitrix, synced_at e o deal_id devolvido pelo n8n', async () => {
    seedQuoteSync();
    upstream.mockResolvedValue(json(200, { deal_id: 777 }));

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(200);
    const row = quotesStore.get('q-1');
    expect(row?.synced_to_bitrix).toBe(true);
    expect(row?.bitrix_deal_id).toBe('777');
    expect(Number.isFinite(Date.parse(String(row?.synced_at)))).toBe(true);
  });

  it('n8n falha (502) libera o claim para o vendedor tentar de novo na hora', async () => {
    seedQuoteSync();
    upstream.mockResolvedValue(json(500, { message: 'crashed' }));

    const res = await handlers.syncQuote(post('sync-quote-bitrix', validQuote));

    expect(res.status).toBe(502);
    expect(quotesStore.get('q-1')).toMatchObject({
      synced_at: null,
      synced_to_bitrix: false,
      bitrix_deal_id: null,
    });
  });

  it('forceResend ignora a janela de deduplicacao e reenvia ao n8n', async () => {
    seedQuoteSync({ synced_at: new Date().toISOString(), synced_to_bitrix: true });
    upstream.mockResolvedValue(json(200, { deal_id: 888 }));

    const res = await handlers.syncQuote(post('sync-quote-bitrix', { ...validQuote, forceResend: true }));

    expect(res.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(quotesStore.get('q-1')?.bitrix_deal_id).toBe('888');
  });
});

// ─── webhook-inbound (HMAC) ────────────────────────────────────────────────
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
