import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, format } from 'date-fns';
import { QuoteValidityDaysField } from '@/components/quotes/QuoteValidityDaysField';

const regras = vi.hoisted(() => ({ validityDays: 7 }));
vi.mock('@/hooks/quotes/useCommercialRules', () => ({
  useCommercialRules: () => ({ rules: regras }),
}));

describe('QuoteValidityDaysField', () => {
  beforeEach(() => {
    regras.validityDays = 7;
  });

  it('dentro do prazo da empresa não mexe na escolha', () => {
    const onChange = vi.fn();
    render(<QuoteValidityDaysField value="7" onChange={onChange} />);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox')).toHaveTextContent('7 dias');
  });

  it('acima do prazo da empresa corta no teto, com a data junto', () => {
    regras.validityDays = 5;
    const onChange = vi.fn();
    render(<QuoteValidityDaysField value="7" onChange={onChange} />);
    expect(onChange).toHaveBeenCalledWith('5', format(addDays(new Date(), 5), 'yyyy-MM-dd'));
    expect(screen.getByRole('combobox')).toHaveTextContent('5 dias');
  });
});
