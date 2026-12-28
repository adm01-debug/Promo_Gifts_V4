import { describe, expect, it } from 'vitest';
import {
  isSecondFactorRefusal,
  reasonMessage,
  sourcedSaveError,
  toSourcedItemError,
} from '../messages';

const HINTS = [
  'item_fora',
  'item_fora_confirmar',
  'item_fora_custo_invalido',
  'item_fora_desligado',
  'item_fora_foto',
  'item_fora_preco',
  'item_fora_sem_custo',
  'item_fora_sem_permissao_de_custo',
  'item_fora_vendedor_sem_dp',
  'segundo_fator',
];

const REASONS = [
  'confirmado_por_compras',
  'custo_fora_da_faixa',
  'custo_vencido',
  'historico',
  'poucos_parecidos',
  'quantidade_menor',
  'sem_custo',
  'valor_alto',
];

describe('frases do item fora do catálogo', () => {
  it('cada dica do banco tem frase própria', () => {
    for (const hint of HINTS) {
      const error = toSourcedItemError({ hint, message: 'texto do banco' }, 'padrão');
      expect(error.message).not.toBe('padrão');
      expect(error.message).not.toBe('texto do banco');
      expect(error.hint).toBe(hint);
    }
  });

  it('cada motivo tem frase e motivo desconhecido não fica mudo', () => {
    const messages = REASONS.map((reason) => reasonMessage(reason));
    expect(new Set(messages).size).toBe(REASONS.length);
    expect(reasonMessage('outro')).toBe('Compras precisa confirmar este item.');
    expect(reasonMessage(null)).toBeNull();
  });

  it('repassa só a frase de preenchimento, nunca o detalhe nem erro de estrutura', () => {
    const rule = { code: '23514', message: 'Informe o fornecedor.' };
    expect(toSourcedItemError(rule, 'padrão').message).toBe('Informe o fornecedor.');
    const leak = {
      code: '23514',
      message: 'new row violates check constraint "x"',
      details: 'Failing row contains (123.45).',
    };
    expect(toSourcedItemError(leak, 'padrão').message).toBe('padrão');
    const other = { code: 'XX000', message: 'Algo interno.', details: '123.45' };
    expect(toSourcedItemError(other, 'padrão').message).toBe('padrão');
  });

  it('reconhece a recusa ao gravar o orçamento e o pedido de segundo fator', () => {
    expect(sourcedSaveError({ hint: 'item_fora_preco' })?.message).toContain('Atualizar valor');
    expect(sourcedSaveError({ hint: 'gravacao_fornecedor' })).toBeNull();
    expect(sourcedSaveError(new Error('x'))).toBeNull();
    expect(isSecondFactorRefusal({ hint: 'segundo_fator' })).toBe(true);
    expect(isSecondFactorRefusal({ hint: 'item_fora' })).toBe(false);
  });
});
