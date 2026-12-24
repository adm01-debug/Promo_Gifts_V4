/**
 * HistoricalPriceOverlay — a badge só aparece com dado real de price_history
 * e a consulta precisa mirar a variante (é nela que a tabela é gravada).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows: Array<Record<string, unknown>> = [];
const eq = vi.fn();
const lte = vi.fn();
const limit = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (col: string, val: string) => {
          eq(col, val);
          return {
            lte: (c2: string, v2: string) => {
              lte(c2, v2);
              return {
                order: () => ({
                  limit: (n: number) => {
                    limit(n);
                    return Promise.resolve({ data: rows, error: null });
                  },
                }),
              };
            },
          };
        },
      }),
    }),
  },
}));

import { HistoricalPriceOverlay } from '../HistoricalPriceOverlay';

const fmt = (v: number) => `R$ ${v.toFixed(2)}`;

describe('HistoricalPriceOverlay', () => {
  beforeEach(() => {
    rows.length = 0;
    eq.mockClear();
    lte.mockClear();
    limit.mockClear();
  });

  it('consulta a variante exata quando variantId é informado', async () => {
    rows.push({ new_values: { price: 80 }, changed_at: '2026-11-01T00:00:00Z' });
    render(
      <HistoricalPriceOverlay
        productId="prod-1"
        variantId="var-9"
        currentPrice={100}
        formatCurrency={fmt}
      />,
    );
    expect(await screen.findByText(/\+25\.0% \(30d\)/)).toBeInTheDocument();
    expect(eq).toHaveBeenCalledWith('variant_id', 'var-9');
  });

  it('ignora entradas que só têm custo e usa a mais recente com price', async () => {
    rows.push({ new_values: { cost: 26 }, changed_at: '2026-11-01T00:00:00Z' });
    rows.push({ new_values: { price: 50 }, changed_at: '2026-10-01T00:00:00Z' });
    render(<HistoricalPriceOverlay productId="var-9" currentPrice={100} formatCurrency={fmt} />);
    expect(await screen.findByText(/\+100\.0% \(30d\)/)).toBeInTheDocument();
  });

  it('não renderiza badge sem histórico', async () => {
    const { container } = render(
      <HistoricalPriceOverlay productId="var-9" currentPrice={100} formatCurrency={fmt} />,
    );
    await new Promise((r) => {
      setTimeout(r, 0);
    });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('C6 — montagem na tabela de comparação', () => {
  const tabela = readFileSync(resolve(__dirname, '../CompareTableView.tsx'), 'utf8');

  it('usa ImageZoomCell na miniatura do produto', () => {
    expect(tabela).toContain("from './ImageZoomCell'");
    expect(tabela).toMatch(/<ImageZoomCell[\s\S]{0,400}onClick=/);
  });

  it('usa HistoricalPriceOverlay na linha de preço unitário', () => {
    expect(tabela).toContain("from './HistoricalPriceOverlay'");
    expect(tabela).toMatch(/<HistoricalPriceOverlay[\s\S]{0,400}currentPrice=/);
  });
});
