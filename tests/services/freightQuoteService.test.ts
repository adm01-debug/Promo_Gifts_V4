/**
 * Servico de cotacao: o status HTTP do contrato tem que virar um motivo que a
 * tela sabe explicar. Erro de transporte sem status nao pode virar "recusado".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ invokeEdge: vi.fn() }));
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: h.invokeEdge }));

import {
  failureDoErro,
  motivoDoStatus,
  requestFreightQuote,
} from '@/services/freightQuoteService';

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

describe('motivoDoStatus', () => {
  it('traduz a tabela do contrato', () => {
    expect(motivoDoStatus(400)).toBe('invalid_request');
    expect(motivoDoStatus(401)).toBe('unauthorized');
    expect(motivoDoStatus(429)).toBe('rate_limited');
    expect(motivoDoStatus(502)).toBe('carrier_error');
    expect(motivoDoStatus(504)).toBe('carrier_timeout');
  });

  it('sem status e status fora da tabela sao falha de transporte', () => {
    expect(motivoDoStatus(undefined)).toBe('network');
    expect(motivoDoStatus(500)).toBe('network');
    expect(motivoDoStatus(418)).toBe('network');
  });
});

describe('failureDoErro', () => {
  it('usa a mensagem do corpo quando ela e curta', () => {
    const f = failureDoErro({ status: 400 }, { error: 'invalid_request', message: 'destination_cep: invalido' });
    expect(f.reason).toBe('invalid_request');
    expect(f.message).toBe('destination_cep: invalido');
  });

  it('descarta corpo sem mensagem e mensagem gigante (evita despejo de HTML)', () => {
    expect(failureDoErro({ status: 502 }, null).message).toContain('manual');
    expect(failureDoErro({ status: 502 }, { message: 'x'.repeat(201) }).message).toContain('manual');
    expect(failureDoErro({ status: 502 }, { message: '   ' }).message).toContain('manual');
  });
});

describe('requestFreightQuote', () => {
  beforeEach(() => {
    h.invokeEdge.mockReset();
  });

  it('nao chama a edge quando o pedido esta fora do contrato', async () => {
    const r = await requestFreightQuote({ ...PEDIDO, destination_cep: '01310100' });
    expect(r.status).toBe('failed');
    if (r.status !== 'failed') return;
    expect(r.failure.reason).toBe('invalid_request');
    expect(h.invokeEdge).not.toHaveBeenCalled();
  });

  it('sucesso devolve a resposta do contrato', async () => {
    h.invokeEdge.mockResolvedValue({ data: RESPOSTA, error: null, requestId: 'r-1' });
    const r = await requestFreightQuote(PEDIDO);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.response.quote_id).toBe('q-1');
    expect(h.invokeEdge).toHaveBeenCalledWith('freight-quote', expect.objectContaining({
      body: PEDIDO,
      maxRetries: 1,
      preserveErrorData: true,
    }));
  });

  it('429 vira rate_limited com a mensagem do corpo', async () => {
    h.invokeEdge.mockResolvedValue({
      data: { error: 'rate_limited', message: 'Muitas cotacoes' },
      error: { status: 429, message: 'Too Many Requests' },
      requestId: 'r-2',
    });
    const r = await requestFreightQuote(PEDIDO);
    expect(r.status).toBe('failed');
    if (r.status !== 'failed') return;
    expect(r.failure.reason).toBe('rate_limited');
    expect(r.failure.message).toBe('Muitas cotacoes');
  });

  it('504 vira carrier_timeout (a tela manda digitar o frete)', async () => {
    h.invokeEdge.mockResolvedValue({ data: null, error: { status: 504 }, requestId: 'r-3' });
    const r = await requestFreightQuote(PEDIDO);
    expect(r.status).toBe('failed');
    if (r.status !== 'failed') return;
    expect(r.failure.reason).toBe('carrier_timeout');
    expect(r.failure.message).toContain('manual');
  });

  it('queda de rede sem status vira network', async () => {
    h.invokeEdge.mockResolvedValue({ data: null, error: { message: 'fetch failed' }, requestId: 'r-4' });
    const r = await requestFreightQuote(PEDIDO);
    expect(r.status).toBe('failed');
    if (r.status !== 'failed') return;
    expect(r.failure.reason).toBe('network');
  });
});