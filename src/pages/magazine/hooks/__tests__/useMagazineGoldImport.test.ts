/**
 * Testes de useMagazineGoldImport — importação integral, em lotes e retomável.
 *
 * Contrato validado:
 *  1. Nenhum erro HTTP ou parcial marca migrated.
 *  2. 201+ revistas são enviadas em múltiplos lotes, sem truncamento.
 *  3. Retry após resposta ambígua reenviará os mesmos localIds idempotentes.
 *  5. Logs incluem `status`, `request_id` (header X-Request-Id) e `error_code`
 *     do body — cobre a correlação para diagnóstico rápido.
 *  6. Sem localStorage legado → não bate na edge, marca migrated direto.
 *  7. Sessão ausente → não bate na edge, não marca migrated.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

// --- Mock fetch ---
type FetchReply =
  | { kind: 'ok'; body: unknown }
  | { kind: 'status'; status: number; body?: unknown; requestIdHeader?: string };

const fetchCalls: Array<{ url: string; init?: RequestInit }> = [];
let importReply: FetchReply = { kind: 'ok', body: { results: [] } };
let importReplyFactory:
  ((requestBody: { magazines?: Array<{ localId?: string }> }) => FetchReply) | null = null;

function makeResponse(reply: FetchReply): Promise<Response> {
  if (reply.kind === 'ok') {
    return Promise.resolve(
      new Response(JSON.stringify(reply.body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (reply.requestIdHeader) headers['x-request-id'] = reply.requestIdHeader;
  return Promise.resolve(
    new Response(JSON.stringify(reply.body ?? { error: `http_${reply.status}` }), {
      status: reply.status,
      headers,
    }),
  );
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input.toString();
  fetchCalls.push({ url, init });
  if (url.includes('magazine-import-local')) {
    const requestBody = JSON.parse(String(init?.body ?? '{}')) as {
      magazines?: Array<{ localId?: string }>;
    };
    return makeResponse(importReplyFactory?.(requestBody) ?? importReply);
  }
  return new Response('{}', { status: 200 });
});
globalThis.fetch = fetchMock as unknown as typeof fetch;

// --- Mock sonner ---
const toastCalls: Array<{ level: string; title: string }> = [];
vi.mock('sonner', () => ({
  toast: {
    success: (title: string) => toastCalls.push({ level: 'success', title }),
    error: (title: string) => toastCalls.push({ level: 'error', title }),
    warn: (title: string) => toastCalls.push({ level: 'warn', title }),
  },
}));

// --- Mock logger — captura eventos para asserts de diagnóstico ---
interface CapturedLog {
  level: 'debug' | 'error' | 'info' | 'warn';
  event: string;
  fields?: Record<string, unknown>;
}
const capturedLogs: CapturedLog[] = [];
vi.mock('@/lib/telemetry/structuredLogger', () => ({
  createClientLogger: () => ({
    scope: 'magazine.gold-import',
    requestId: 'test-req-id',
    debug: (event: string, fields?: Record<string, unknown>) =>
      capturedLogs.push({ level: 'debug', event, fields }),
    info: (event: string, fields?: Record<string, unknown>) =>
      capturedLogs.push({ level: 'info', event, fields }),
    warn: (event: string, fields?: Record<string, unknown>) =>
      capturedLogs.push({ level: 'warn', event, fields }),
    error: (event: string, fields?: Record<string, unknown>) =>
      capturedLogs.push({ level: 'error', event, fields }),
    child: () => ({}) as never,
    headers: () => ({}),
  }),
}));

// --- Mock supabase lazy client (auth.getSession) ---
let sessionToken: string | null = 'valid-access-token';
const telemetry = vi.hoisted(() => [] as Array<{ name: string; metadata: unknown }>);
vi.mock('@/integrations/supabase/client', () => ({
  // eslint-disable-next-line @typescript-eslint/require-await -- assinatura assíncrona intencional (mock/interface Promise)
  supabase: {
    from: () => ({
      insert: (row: { name: string; metadata: unknown }) => {
        telemetry.push(row);
        return Promise.resolve({ error: null });
      },
    }),
    auth: {
      // eslint-disable-next-line @typescript-eslint/require-await -- assinatura assíncrona intencional (mock/interface Promise
      getSession: async () => ({
        data: { session: sessionToken ? { access_token: sessionToken } : null },
      }),
    },
  },
}));

// Importa DEPOIS dos mocks
import { useMagazineGoldImport } from '../useMagazineGoldImport';

const LEGACY_KEY = 'promobrind.magazines.v1';
const MIGRATED_KEY = 'promobrind.magazines.migratedToGold.v1';
const USER_ID = 'user-123';

function makeLegacyMagazine(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'mag_legacy_1',
    ownerId: USER_ID,
    title: 'Revista Legada',
    subtitle: '',
    templateId: 'editorial-vogue',
    branding: {},
    content: {},
    status: 'draft',
    pageOrder: null,
    items: [],
    ...overrides,
  };
}

function resetAll() {
  localStorage.clear();
  fetchCalls.length = 0;
  toastCalls.length = 0;
  capturedLogs.length = 0;
  telemetry.length = 0;
  fetchMock.mockClear();
  importReply = { kind: 'ok', body: { results: [] } };
  importReplyFactory = null;
  sessionToken = 'valid-access-token';
}

beforeEach(() => resetAll());
afterEach(() => vi.clearAllTimers());

describe('useMagazineGoldImport — conclusão integral e batches', () => {
  it('401 → encerra silenciosamente sem marcar migrated', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    importReply = {
      kind: 'status',
      status: 401,
      body: { error: 'unauthorized', request_id: 'req-401-xyz' },
      requestIdHeader: 'req-401-xyz',
    };

    const { result } = renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.importing).toBe(false));

    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
    expect(toastCalls.filter((t) => t.level === 'error')).toHaveLength(0);

    // Log de diagnóstico com status + request_id + error_code
    const failedLog = capturedLogs.find((l) => l.event === 'magazine_import_local_failed');
    expect(failedLog).toBeDefined();
    expect(failedLog?.fields).toMatchObject({
      status: 401,
      request_id: 'req-401-xyz',
      error_code: 'unauthorized',
    });
  });

  it('403 → não marca migrated', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    importReply = {
      kind: 'status',
      status: 403,
      body: { error: 'forbidden', request_id: 'req-403-abc' },
    };

    renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();

    const failedLog = capturedLogs.find((l) => l.event === 'magazine_import_local_failed');
    expect(failedLog?.fields).toMatchObject({ status: 403, request_id: 'req-403-abc' });
  });

  it('500 (não-auth) → NÃO marca migrated (tenta de novo depois)', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    importReply = { kind: 'status', status: 500, body: { error: 'boom' } };

    renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    // Aguarda o hook estabilizar sem marcar migrated
    await new Promise<void>((r) => {
      setTimeout(r, 20);
    });
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
  });

  it('após resposta ambígua, novo mount repete o mesmo localId e conclui', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    importReply = { kind: 'status', status: 503, body: { error: 'upstream_timeout' } };

    const first = renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
    first.unmount();

    importReplyFactory = (body) => {
      const results = (body.magazines ?? []).map(({ localId }) => ({
        localId,
        newId: `server-${localId}`,
        publicToken: null,
        idempotent: true,
      }));
      return {
        kind: 'ok',
        body: { results, complete: true, successCount: results.length, failureCount: 0 },
      };
    };

    renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(localStorage.getItem(MIGRATED_KEY)).toBe('1'));
    const ids = fetchCalls.map(
      (call) =>
        (JSON.parse(String(call.init?.body)) as { magazines: Array<{ localId: string }> })
          .magazines[0]?.localId,
    );
    expect(ids).toEqual(['mag_legacy_1', 'mag_legacy_1']);
  });

  it('não marca migrated quando uma resposta 200 contém falha parcial', async () => {
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify([
        makeLegacyMagazine({ id: 'mag-ok' }),
        makeLegacyMagazine({ id: 'mag-fail' }),
      ]),
    );
    importReply = {
      kind: 'ok',
      body: {
        results: [
          { localId: 'mag-ok', newId: 'server-ok', publicToken: null },
          { localId: 'mag-fail', newId: null, publicToken: null, error: 'invalid_payload' },
        ],
        complete: false,
        successCount: 1,
        failureCount: 1,
      },
    };

    const { result } = renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(result.current.lastResult).toHaveLength(2));
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
  });

  it('envia 201 revistas em lotes de 200+1 e só então marca migrated', async () => {
    const magazines = Array.from({ length: 201 }, (_, index) =>
      makeLegacyMagazine({ id: `mag-${index}` }),
    );
    localStorage.setItem(LEGACY_KEY, JSON.stringify(magazines));
    importReplyFactory = (body) => {
      const results = (body.magazines ?? []).map(({ localId }) => ({
        localId,
        newId: `server-${localId}`,
        publicToken: null,
      }));
      return {
        kind: 'ok',
        body: { results, complete: true, successCount: results.length, failureCount: 0 },
      };
    };

    const { result } = renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.lastResult).toHaveLength(201));
    expect(localStorage.getItem(MIGRATED_KEY)).toBe('1');
    const sizes = fetchCalls.map(
      (call) => (JSON.parse(String(call.init?.body)) as { magazines: unknown[] }).magazines.length,
    );
    expect(sizes).toEqual([200, 1]);
  });

  it('preserva pageOrder e IDs locais dos itens para remapeamento transacional', async () => {
    const itemId = 'item_local_1';
    const pageOrder = {
      version: 2,
      pages: [
        { id: 'cover', kind: 'cover' },
        { id: 'products', kind: 'products', itemIds: [itemId] },
        { id: 'contact', kind: 'contact' },
      ],
    };
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify([
        makeLegacyMagazine({
          pageOrder,
          items: [
            {
              id: itemId,
              productId: '10000000-0000-0000-0000-000000000001',
              productSnapshot: {},
              position: 0,
              pageNumber: null,
              overrides: {},
            },
          ],
        }),
      ]),
    );
    importReplyFactory = (body) => {
      const results = (body.magazines ?? []).map(({ localId }) => ({
        localId,
        newId: 'server-id',
        publicToken: null,
      }));
      return {
        kind: 'ok',
        body: { results, complete: true, successCount: 1, failureCount: 0 },
      };
    };

    renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = (
      JSON.parse(String(fetchCalls[0]?.init?.body)) as {
        magazines: Array<{
          pageOrder: unknown;
          items: Array<{ localItemId: string }>;
        }>;
      }
    ).magazines[0];
    expect(sent.pageOrder).toEqual(pageOrder);
    expect(sent.items[0].localItemId).toBe(itemId);
  });

  it('não trunca revista com mais de 500 itens nem marca migrated após rejeição', async () => {
    const items = Array.from({ length: 501 }, (_, index) => ({
      id: `item-${index}`,
      productId: `10000000-0000-0000-0000-${String(index).padStart(12, '0')}`,
      productSnapshot: {},
      position: index,
      pageNumber: null,
      overrides: {},
    }));
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify([makeLegacyMagazine({ id: 'mag-too-large', items })]),
    );
    importReply = {
      kind: 'status',
      status: 400,
      body: { error: 'invalid_request', details: { magazines: ['Too many items'] } },
    };

    renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(String(fetchCalls[0]?.init?.body)) as {
      magazines: Array<{ items: unknown[] }>;
    };
    expect(sent.magazines[0]?.items).toHaveLength(501);
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
  });

  it('sem localStorage legado → marca migrated direto, não chama edge', async () => {
    // localStorage vazio
    renderHook(() => useMagazineGoldImport(USER_ID));
    await waitFor(() => expect(localStorage.getItem(MIGRATED_KEY)).toBe('1'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sem sessão → não chama edge, não marca migrated', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    sessionToken = null;

    const { result } = renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() =>
      expect(capturedLogs.some((log) => log.event === 'magazine_import_local_skipped')).toBe(true),
    );
    await waitFor(() => expect(result.current.importing).toBe(false));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem(MIGRATED_KEY)).toBeNull();
  });

  it('extrai request_id do header quando o body não é JSON válido', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    // Body malformado — header ainda deve ser lido
    importReply = {
      kind: 'status',
      status: 401,
      body: 'not-json' as unknown as Record<string, unknown>,
      requestIdHeader: 'req-header-only',
    };

    renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() =>
      expect(capturedLogs.some((l) => l.event === 'magazine_import_local_failed')).toBe(true),
    );
    const failedLog = capturedLogs.find((l) => l.event === 'magazine_import_local_failed');
    expect(failedLog?.fields?.status).toBe(401);
    // request_id vem do header quando body falha
    expect(failedLog?.fields?.request_id).toBe('req-header-only');
  });
});

describe('useMagazineGoldImport — evento consultável', () => {
  it('grava o desfecho em frontend_telemetry, sem dado da revista', async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([makeLegacyMagazine()]));
    importReply = { kind: 'status', status: 503, body: { error: 'indisponivel' } };

    renderHook(() => useMagazineGoldImport(USER_ID));

    await waitFor(() => expect(telemetry.length).toBeGreaterThan(0));
    expect(telemetry[0]).toMatchObject({
      name: 'magazine.gold-import:failed',
      metadata: { status: 503, error_code: 'indisponivel', batch_offset: 0 },
    });
    expect(JSON.stringify(telemetry)).not.toContain('Revista Legada');
  });
});
