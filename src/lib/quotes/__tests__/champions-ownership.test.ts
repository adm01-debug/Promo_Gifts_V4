import { describe, expect, it } from 'vitest';
import {
  CHAMPIONS_OWNED_QUOTE_STATUSES,
  ChampionsOwnedQuoteActionError,
  assertQuoteOrderConversionInGifts,
  assertQuoteStatusWritableInGifts,
  isChampionsOwnedQuoteStatus,
} from '@/lib/quotes/champions-ownership';
import { RlsDeniedError, sanitizeError } from '@/lib/security/sanitize-error';

describe('champions-ownership — decisão do dono 13/12/2026', () => {
  it('approved, rejected e converted são do Promo Champions', () => {
    expect([...CHAMPIONS_OWNED_QUOTE_STATUSES]).toEqual(['approved', 'rejected', 'converted']);
    for (const status of CHAMPIONS_OWNED_QUOTE_STATUSES) {
      expect(isChampionsOwnedQuoteStatus(status)).toBe(true);
    }
  });

  it.each([
    'draft',
    'pending',
    'pending_approval',
    'sent',
    'viewed',
    'expired',
    'cancelled',
    null,
    undefined,
  ])('%s continua sendo do Gifts', (status) => {
    expect(isChampionsOwnedQuoteStatus(status)).toBe(false);
    expect(() => assertQuoteStatusWritableInGifts(status)).not.toThrow();
  });

  it('recusa gravar status do Champions com mensagem em PT-BR', () => {
    expect(() => assertQuoteStatusWritableInGifts('approved')).toThrow(
      'Aprovação e pedido ficam no Promo Champions: marcar o orçamento como "Aprovado" não é feito no Gifts.',
    );
  });

  it('recusa converter em pedido', () => {
    expect(() => assertQuoteOrderConversionInGifts()).toThrow(/converter em pedido/);
  });

  it('o erro passa pelo sanitizeError com a mensagem (não vira genérico)', () => {
    const err = new ChampionsOwnedQuoteActionError('converter em pedido');
    expect(err).toBeInstanceOf(RlsDeniedError);
    expect(sanitizeError(err)).toBe(err.message);
  });
});
