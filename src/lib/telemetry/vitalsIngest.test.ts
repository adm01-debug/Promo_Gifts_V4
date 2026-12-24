import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeEdge = vi.fn();
const getSession = vi.fn();
const isPaused = vi.fn(() => false);

vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: (...a: unknown[]) => invokeEdge(...a) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));
vi.mock('./instrumentationControl', () => ({ isInstrumentationPaused: () => isPaused() }));

import {
  VITALS_BATCH_MAX,
  VITALS_FLUSH_DELAY_MS,
  flushWebVitals,
  queueWebVital,
  resetVitalsIngestForTests,
} from './vitalsIngest';

const lcp = { metric: 'lcp', value: 2100.12345, rating: 'good' as const, route: '/catalogo' };

describe('vitalsIngest', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    invokeEdge.mockReset();
    invokeEdge.mockResolvedValue({ data: { ok: true }, error: null, requestId: 'r' });
    getSession.mockReset();
    getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
    isPaused.mockReturnValue(false);
    resetVitalsIngestForTests();
  });

  it('envia o lote após o atraso, só com os campos esperados', async () => {
    queueWebVital(lcp);
    expect(invokeEdge).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(VITALS_FLUSH_DELAY_MS + 1);
    expect(invokeEdge).toHaveBeenCalledWith(
      'app-vitals-ingest',
      expect.objectContaining({
        body: { metrics: [{ name: 'lcp', value: 2100.123, rating: 'good', route: '/catalogo' }] },
      }),
    );
  });

  it('ignora métricas fora da lista, valores inválidos e instrumentação pausada', async () => {
    queueWebVital({ ...lcp, metric: 'route_change' });
    queueWebVital({ ...lcp, value: Number.NaN });
    queueWebVital({ ...lcp, value: -1 });
    isPaused.mockReturnValue(true);
    queueWebVital(lcp);
    expect(await flushWebVitals()).toBe(0);
    expect(invokeEdge).not.toHaveBeenCalled();
  });

  it('descarrega ao atingir o tamanho máximo do lote', async () => {
    for (let i = 0; i < VITALS_BATCH_MAX; i += 1) queueWebVital(lcp);
    await vi.advanceTimersByTimeAsync(0);
    expect(invokeEdge).toHaveBeenCalledTimes(1);
    const body = invokeEdge.mock.calls[0][1].body as { metrics: unknown[] };
    expect(body.metrics).toHaveLength(VITALS_BATCH_MAX);
  });

  it('sem sessão não chama a edge (ela exige JWT)', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    queueWebVital(lcp);
    expect(await flushWebVitals()).toBe(0);
    expect(invokeEdge).not.toHaveBeenCalled();
  });

  it('erro da edge ou exceção não propaga nem re-enfileira', async () => {
    invokeEdge.mockResolvedValueOnce({
      data: null,
      error: { message: 'x', name: 'e', status: 500 },
    });
    queueWebVital(lcp);
    expect(await flushWebVitals()).toBe(0);

    invokeEdge.mockRejectedValueOnce(new Error('rede'));
    queueWebVital(lcp);
    await expect(flushWebVitals()).resolves.toBe(0);

    expect(await flushWebVitals()).toBe(0);
    expect(invokeEdge).toHaveBeenCalledTimes(2);
  });
});
