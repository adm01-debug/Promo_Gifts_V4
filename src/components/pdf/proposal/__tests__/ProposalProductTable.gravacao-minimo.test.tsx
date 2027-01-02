/**
 * E223 — tela, totais e PDF usam o mesmo valor de gravação com o mínimo aplicado.
 *
 * Mesmo cenário de tests/sql/gravacao-minimo/assert.sql (banco): 40 peças a 5,00,
 * gravação calculada 40,00, mínimo 100,00 → total 300,00, e não 240,00.
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateMarkedSubtotal, calculateQuoteTotals } from '@/hooks/quotes/quoteHelpers';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { ProposalProductTable } from '../ProposalProductTable';

// Como a tela monta a gravação a partir da resposta oficial: o unitário continua
// sem o mínimo; só total_cobrado (→ total_cost) o carrega.
const gravacao = { technique_name: 'Laser', colors_count: 1, unit_cost: 1, total_cost: 100 };

const item: QuoteItem = {
  product_id: 'p1',
  product_name: 'Produto',
  quantity: 40,
  unit_price: 5,
  personalizations: [gravacao],
};

describe('E223 — mínimo da gravação na tela e no PDF', () => {
  it('totais do orçamento cobram o mínimo, não unitário x quantidade', () => {
    expect(calculateQuoteTotals({}, [item]).total).toBe(300);
    expect(calculateMarkedSubtotal([item], 0)).toBe(300);
  });

  it('PDF mostra a mesma linha de 300,00', () => {
    const out = renderToStaticMarkup(
      <ProposalProductTable
        items={[{ name: 'Produto', quantity: 40, unitPrice: 5, personalizations: [gravacao] }]}
      />,
    ).replace(/\s/g, ' ');
    expect(out).toContain('300,00');
    expect(out).not.toContain('240,00');
  });

  it('item sem gravação não paga mínimo', () => {
    expect(calculateQuoteTotals({}, [{ ...item, personalizations: [] }]).total).toBe(200);
  });
});
