/**
 * Cotação de frete e envio de métricas pedem UMA tentativa. Passavam
 * `maxRetries: 0`, que o laço de `safeAuthCall` lia como "nenhuma tentativa":
 * a tela mostrava erro sem nunca ter chamado o servidor. Os testes dos dois
 * serviços simulam `invokeEdge`, por isso não viam; aqui só o cliente Supabase
 * é simulado.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ invoke: vi.fn(), getSession: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: h.invoke }, auth: { getSession: h.getSession } },
}));
vi.mock('@/lib/telemetry/instrumentationControl', () => ({ isInstrumentationPaused: () => false }));

import { __resetBreakers, safeAuthCall } from '@/lib/auth/safeAuthCall';
import {
  flushWebVitals,
  queueWebVital,
  resetVitalsIngestForTests,
} from '@/lib/telemetry/vitalsIngest';
import { requestFreightQuote } from '@/services/freightQuoteService';

const PEDIDO = {
  origin_cep: '03377-000',
  destination_cep: '01310-100',
  declared_value_brl: 4800.5,
  volumes: [{ height_cm: 42, width_cm: 42, length_cm: 42, weight_g: 1251 }],
  ready_date: '2026-12-15',
};

const RESPOSTA = {
  quote_id: 'q-1',
  options: [
    {
      carrier: 'Loggi',
      service: 'Express',
      price_brl: 42.9,
      transit_business_days: 3,
      option_id: 'loggi-express',
    },
  ],
  computed_at: '2026-12-13T10:00:00.000Z',
};

describe('uma tentativa pedida é uma chamada feita', () => {
  beforeEach(() => {
    __resetBreakers();
    resetVitalsIngestForTests();
    h.invoke.mockReset();
    h.getSession.mockReset();
    h.getSession.mockResolvedValue({ data: { session: { access_token: 't' } } });
  });

  it('a cotação chama freight-quote uma vez e devolve as opções', async () => {
    h.invoke.mockResolvedValue({ data: RESPOSTA, error: null });

    const r = await requestFreightQuote(PEDIDO);

    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(h.invoke.mock.calls[0]?.[0]).toBe('freight-quote');
    expect(r).toEqual({ status: 'ok', response: RESPOSTA });
  });

  it('a cotação que falha não é repetida', async () => {
    h.invoke.mockRejectedValue(new Error('Failed to fetch'));

    const r = await requestFreightQuote(PEDIDO);

    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(r.status).toBe('failed');
  });

  it('o lote de métricas chama app-vitals-ingest uma vez', async () => {
    h.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    queueWebVital({ metric: 'lcp', value: 2100, rating: 'good', route: '/catalogo' });

    expect(await flushWebVitals()).toBe(1);

    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(h.invoke.mock.calls[0]?.[0]).toBe('app-vitals-ingest');
  });

  it.each([0, -1])('maxRetries=%s ainda faz uma tentativa', async (maxRetries) => {
    const call = vi.fn(() => Promise.resolve({ data: { ok: true }, error: null }));

    const r = await safeAuthCall(call, { op: 'teste', maxRetries });

    expect(call).toHaveBeenCalledTimes(1);
    expect(r.kind).toBe('ok');
  });
});
