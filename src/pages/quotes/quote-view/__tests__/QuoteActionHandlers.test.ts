/**
 * Testes — QuoteActionHandlers
 *
 * Invariantes testadas:
 *   - formatCurrency: formata valor em BRL
 *   - calcPersTotal: retorna total_cost diretamente (sem recalcular por qty)
 *   - formatCNPJ: formata 14 dígitos corretamente
 *   - buildWhatsAppUrl: link de proposta não promete aprovação pública (FT-022)
 */
import { describe, it, expect } from 'vitest';
import {
  buildWhatsAppUrl,
  formatCurrency,
  calcPersTotal,
  formatCNPJ,
} from '../QuoteActionHandlers';
import type { Quote } from '@/hooks/quotes';

// ── Utilitários puros ─────────────────────────────────────────────────────────
describe('formatCurrency', () => {
  it('formata valor em BRL', () => {
    const result = formatCurrency(1500);
    expect(result).toContain('1.500');
    expect(result).toContain('R$');
  });
});

describe('calcPersTotal', () => {
  it('retorna total_cost diretamente sem recalcular por qty', () => {
    expect(calcPersTotal(300, 10)).toBe(300);
    expect(calcPersTotal(50)).toBe(50);
  });
});

describe('formatCNPJ', () => {
  it('formata 14 dígitos no padrão CNPJ', () => {
    expect(formatCNPJ('12345678000195')).toBe('12.345.678/0001-95');
  });

  it('retorna o valor original quando nao tem 14 digitos', () => {
    expect(formatCNPJ('123')).toBe('123');
  });
});

describe('buildWhatsAppUrl', () => {
  const baseQuote = {
    quote_number: 'ORC-123',
    total: 1500,
    valid_until: null,
    client_phone: '11987654321',
  } as unknown as Quote;

  const decode = (url: string) => decodeURIComponent(new URL(url).searchParams.get('text') ?? '');

  it('usa o rótulo "link da proposta" e inclui o link', () => {
    const text = decode(buildWhatsAppUrl(baseQuote, 'https://app.test/orcamentos/abc'));

    expect(text).toContain('ORC-123');
    expect(text).toContain('https://app.test/orcamentos/abc');
    expect(text).toMatch(/Link da proposta:/);
  });

  it('não promete aprovação: /orcamentos/:id é rota protegida', () => {
    const text = decode(buildWhatsAppUrl(baseQuote, 'https://app.test/orcamentos/abc'));

    expect(text).not.toMatch(/Aprovar/i);
  });

  it('sem link, monta mensagem sem a seção de link', () => {
    const text = decode(buildWhatsAppUrl(baseQuote, null));

    expect(text).toContain('ORC-123');
    expect(text).not.toMatch(/Link da proposta:/);
  });

  it('sem telefone cai no seletor de contato do wa.me', () => {
    const url = buildWhatsAppUrl({ ...baseQuote, client_phone: null } as Quote, null);

    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
  });
});
