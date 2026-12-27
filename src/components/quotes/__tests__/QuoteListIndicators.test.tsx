import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuoteListIndicators, summarizeQuotes } from '../QuoteListIndicators';

describe('QuoteListIndicators', () => {
  it('calcula conversão, valor em aberto e valor médio', () => {
    expect(
      summarizeQuotes([
        { status: 'approved', total: 100 },
        { status: 'converted', total: 100 },
        { status: 'rejected', total: 100 },
        { status: 'sent', total: 300 },
        { status: 'draft', total: 0 },
      ]),
    ).toEqual({ conversionRate: (2 / 3) * 100, openValue: 300, averageValue: 120 });
  });

  it('sem resposta nem orçamento mostra traço, não zero por cento', () => {
    render(<QuoteListIndicators quotes={[]} />);

    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByText('0%')).toBeNull();
  });
});
