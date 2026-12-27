import { describe, expect, it } from 'vitest';
import { pedidoEhMeu } from '../discountDecision';

const pedido = {
  seller_id: 'pediu',
  quotes: { seller_id: 'vende', created_by: 'criou', assigned_to: 'responde' },
};

describe('pedidoEhMeu', () => {
  it.each(['pediu', 'vende', 'criou', 'responde'])('%s não decide', (id) => {
    expect(pedidoEhMeu(pedido, id)).toBe(true);
  });
  it('outra pessoa pode; sem usuário ou com campos vazios não casa por engano', () => {
    expect(pedidoEhMeu(pedido, 'outro')).toBe(false);
    expect(pedidoEhMeu({ seller_id: null, quotes: null }, null)).toBe(false);
  });
});
