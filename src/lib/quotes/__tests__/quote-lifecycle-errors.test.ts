import { describe, expect, it } from 'vitest';
import {
  mapQuoteCancelError,
  mapQuoteConvertError,
  parseConvertedOrder,
} from '@/lib/quotes/quote-lifecycle-errors';

describe('mapQuoteCancelError', () => {
  it('traduz P0002 (não encontrado)', () => {
    expect(mapQuoteCancelError({ code: 'P0002', message: 'x' })).toMatch(/não encontrado/i);
  });
  it('traduz 42501 (sem permissão)', () => {
    expect(mapQuoteCancelError({ code: '42501', message: 'x' })).toMatch(/Sem permissão/);
  });
  it('23514 de orçamento convertido/cancelado', () => {
    expect(
      mapQuoteCancelError({ code: '23514', message: 'Não é possível cancelar ... "converted"' }),
    ).toMatch(/convertido ou cancelado/);
  });
  it('23514 de imutabilidade (aprovado)', () => {
    expect(mapQuoteCancelError({ code: '23514', message: 'quote immutable' })).toMatch(/aprovado/);
  });
  it('mensagem desconhecida passa adiante; vazio cai no padrão', () => {
    expect(mapQuoteCancelError({ message: 'boom' })).toBe('boom');
    expect(mapQuoteCancelError({})).toMatch(/Não foi possível cancelar/);
  });
});

describe('mapQuoteConvertError', () => {
  it('42501 e mensagem "Sem permissão"', () => {
    expect(mapQuoteConvertError({ code: '42501', message: 'x' })).toMatch(/vendedor responsável/);
    expect(mapQuoteConvertError({ message: 'Sem permissão: apenas ...' })).toMatch(/coordenador/);
  });
  it('já convertido', () => {
    expect(mapQuoteConvertError({ message: 'Este orçamento já foi convertido em pedido' })).toMatch(
      /já foi convertido/,
    );
  });
  it('não aprovado', () => {
    expect(
      mapQuoteConvertError({ message: 'Apenas orçamentos aprovados podem ser convertidos' }),
    ).toMatch(/aprovado/);
  });
  it('não encontrado e fallback', () => {
    expect(mapQuoteConvertError({ message: 'Orçamento não encontrado' })).toMatch(/não encontrado/);
    expect(mapQuoteConvertError(new Error(''))).toMatch(/Não foi possível converter/);
  });
});

describe('parseConvertedOrder', () => {
  it('lê id/order_number/status do jsonb', () => {
    expect(parseConvertedOrder({ id: 'o1', order_number: '1001', status: 'confirmed' })).toEqual({
      id: 'o1',
      order_number: '1001',
      status: 'confirmed',
    });
  });
  it('rejeita resposta sem id', () => {
    expect(() => parseConvertedOrder(null)).toThrow(/inválida/);
    expect(() => parseConvertedOrder({ order_number: '1' })).toThrow(/inválida/);
  });
});
