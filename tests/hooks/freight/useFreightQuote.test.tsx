/**
 * Cotacao de frete no hook: plano incompleto nao cota, feriado que falha nao
 * impede, e resposta velha nao sobrescreve cotacao nova.
 */
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FreightPlan, ShippingBox } from '@/lib/freight';

const h = vi.hoisted(() => ({
  requestFreightQuote: vi.fn(),
  listAll: vi.fn(),
}));
vi.mock('@/services/freightQuoteService', () => ({
  requestFreightQuote: h.requestFreightQuote,
}));
vi.mock('@/services/businessCalendarService', () => ({
  businessCalendarService: { listAll: h.listAll },
}));

import { useFreightQuote } from '@/hooks/freight/useFreightQuote';

const CAIXA: ShippingBox = {
  id: 'box-g',
  code: 'G',
  name: 'Caixa G',
  inner: { heightCm: 40, widthCm: 40, lengthCm: 40 },
  outer: { heightCm: 42, widthCm: 42, lengthCm: 42 },
  emptyWeightG: 500,
  maxWeightG: 20_000,
  fillFactor: 0.8,
};

const PARAMS = {
  originCep: '03377-000',
  destinationCep: '01310-100',
  declaredValueBrl: 4800.5,
  readyDate: '2026-12-15',
};

function planoOk(): FreightPlan {
  return {
    status: 'ok',
    volumes: [
      {
        box: CAIXA,
        items: [{ productId: 'p1', quantity: 2 }],
        grossWeightG: 1250.4,
        cubicWeightG: { correios: 5000, rodoviario: 6000 },
        volumeM3: 0.074,
        fillRatio: 0.6,
      },
    ],
    totals: { boxesByCode: { G: 1 }, grossWeightG: 1250.4, volumeM3: 0.074 },
    warnings: [],
    missing: [],
    mixMode: 'misturar',
    computedAt: '2026-12-13T10:00:00.000Z',
    itemsHash: 'hash-1',
  };
}

const RESPOSTA = {
  quote_id: 'q-1',
  computed_at: '2026-12-13T10:00:00.000Z',
  options: [
    { carrier: 'Loggi', service: 'Express', price_brl: 42.9, transit_business_days: 3, option_id: 'express' },
    { carrier: 'Loggi', service: 'Economico', price_brl: 30.5, transit_business_days: 7, option_id: 'economico' },
  ],
};

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useFreightQuote(), { wrapper });
}

describe('useFreightQuote', () => {
  beforeEach(() => {
    h.requestFreightQuote.mockReset();
    h.listAll.mockReset();
    h.listAll.mockResolvedValue([]);
  });

  it('plano incompleto nao chega a cotar', async () => {
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: { ...planoOk(), status: 'dados_insuficientes' }, params: PARAMS });
    });
    expect(result.current.state.kind).toBe('invalid');
    expect(h.requestFreightQuote).not.toHaveBeenCalled();
    expect(h.listAll).not.toHaveBeenCalled();
  });

  it('sucesso ranqueia com a data de prontidao e expoe quote_id', async () => {
    h.requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    expect(result.current.state.kind).toBe('ready');
    if (result.current.state.kind !== 'ready') return;
    expect(result.current.state.quoteId).toBe('q-1');
    expect(result.current.state.ranking.cheapest.option.option_id).toBe('economico');
    expect(result.current.state.ranking.fastest.option.option_id).toBe('express');
    expect(result.current.state.ranking.ranked.map((r) => r.arrivalDate)).toEqual(['2026-12-24', '2026-12-18']);
  });

  it('feriado da Promo adia a chegada', async () => {
    h.listAll.mockResolvedValue([{ day: '2026-12-16', description: 'Feriado', created_at: '', created_by: null }]);
    h.requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    if (result.current.state.kind !== 'ready') throw new Error('esperava ready');
    const express = result.current.state.ranking.ranked.find((r) => r.option.option_id === 'express');
    expect(express?.arrivalDate).toBe('2026-12-21');
  });

  it('calendario que falha nao impede a cotacao', async () => {
    h.listAll.mockRejectedValue(new Error('rpc fora'));
    h.requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    expect(result.current.state.kind).toBe('ready');
  });

  it('data pedida pelo cliente marca atraso', async () => {
    h.requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS, requestedDate: '2026-12-16' });
    });
    if (result.current.state.kind !== 'ready') throw new Error('esperava ready');
    expect(result.current.state.ranking.noneOnTime).toBe(true);
    expect(result.current.state.ranking.recommended.option.option_id).toBe('express');
  });

  it('falha do servico vira failed com motivo', async () => {
    h.requestFreightQuote.mockResolvedValue({
      status: 'failed',
      failure: { reason: 'carrier_timeout', message: 'A transportadora nao respondeu a tempo.' },
    });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    expect(result.current.state.kind).toBe('failed');
    if (result.current.state.kind !== 'failed') return;
    expect(result.current.state.reason).toBe('carrier_timeout');
  });

  it('resposta velha nao sobrescreve a cotacao nova', async () => {
    let resolverPrimeira: (v: unknown) => void = () => undefined;
    const primeira = new Promise((resolve) => { resolverPrimeira = resolve; });
    h.requestFreightQuote.mockReturnValueOnce(primeira);
    h.requestFreightQuote.mockResolvedValueOnce({
      status: 'ok',
      response: { ...RESPOSTA, quote_id: 'q-2' },
    });

    const { result } = montar();
    let pendente: Promise<void> = Promise.resolve();
    act(() => {
      pendente = result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    await act(async () => {
      resolverPrimeira({ status: 'ok', response: RESPOSTA });
      await pendente;
    });
    if (result.current.state.kind !== 'ready') throw new Error('esperava ready');
    expect(result.current.state.quoteId).toBe('q-2');
    expect(h.requestFreightQuote).toHaveBeenCalledTimes(2);
  });

  it('reset volta para idle', async () => {
    h.requestFreightQuote.mockResolvedValue({ status: 'ok', response: RESPOSTA });
    const { result } = montar();
    await act(async () => {
      await result.current.quoteFreight({ plan: planoOk(), params: PARAMS });
    });
    act(() => result.current.reset());
    expect(result.current.state.kind).toBe('idle');
  });
});