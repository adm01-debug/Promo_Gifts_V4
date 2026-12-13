/**
 * Decisão do dono (13/12/2026): link de aprovação por clique desligado — a
 * aprovação vale só por e-mail corporativo (RN-24) e é registrada no Champions.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: h.from, auth: { getUser: h.getUser } },
}));

import { QuoteApprovalLinkButton } from '@/components/quotes/QuoteApprovalLinkButton';

describe('QuoteApprovalLinkButton', () => {
  it('mostra o aviso do Promo Champions no lugar do botão e não gera token', () => {
    render(<QuoteApprovalLinkButton quoteId="q1" quoteNumber="ORC-1" status="sent" />);
    expect(screen.getByTestId('quote-champions-ownership-notice')).toHaveTextContent(
      'Aprovação e pedido ficam no Promo Champions',
    );
    expect(screen.queryByTestId('quote-approval-link')).toBeNull();
    expect(h.from).not.toHaveBeenCalled();
    expect(h.getUser).not.toHaveBeenCalled();
  });

  it('orçamento já fechado continua sem nada', () => {
    render(<QuoteApprovalLinkButton quoteId="q1" status="approved" />);
    expect(screen.queryByTestId('quote-champions-ownership-notice')).toBeNull();
    expect(screen.queryByTestId('quote-approval-link')).toBeNull();
  });
});
