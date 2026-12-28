/** Regras de tela do carrinho e do orçamento, contra o código de produção. */
import { describe, expect, it } from 'vitest';
import { getStatusCfg, STATUS_CONFIG } from '@/components/cart/CartUtilComponents';
import { formatCNPJ } from '@/pages/quotes/quote-view/QuoteActionHandlers';

describe('status do carrinho', () => {
  it('tem os dois estados do ciclo, com rótulo e cor próprios', () => {
    expect(Object.keys(STATUS_CONFIG)).toEqual(['em_separacao', 'pronto_orcamento']);
    expect(getStatusCfg('em_separacao').label).toBe('Separação');
    expect(getStatusCfg('pronto_orcamento').label).toBe('Pronto p/ orçamento');
    expect(STATUS_CONFIG.em_separacao.color).not.toBe(STATUS_CONFIG.pronto_orcamento.color);
  });

  it.each(['novo', 'em_negociacao', '', null, undefined])(
    'estado antigo ou vazio (%s) cai em Separação',
    (status) => {
      expect(getStatusCfg(status)).toBe(STATUS_CONFIG.em_separacao);
    },
  );
});

describe('CNPJ na proposta', () => {
  it('formata 14 dígitos, com ou sem máscara', () => {
    expect(formatCNPJ('12345678000190')).toBe('12.345.678/0001-90');
    expect(formatCNPJ('12.345.678/0001-90')).toBe('12.345.678/0001-90');
  });

  it('devolve como veio quando não tem 14 dígitos', () => {
    expect(formatCNPJ('123456')).toBe('123456');
    expect(formatCNPJ('')).toBe('');
  });
});
