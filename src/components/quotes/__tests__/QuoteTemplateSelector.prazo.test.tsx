/**
 * Aplicar um template com prazo precisa mudar o campo que o vendedor vê.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuoteTemplateSelector } from '../QuoteTemplateSelector';

const h = vi.hoisted(() => ({ prazo: '' }));

vi.mock('@/components/quotes/QuoteTemplatesList', () => ({
  QuoteTemplatesList: ({ onApplyTemplate }: { onApplyTemplate: (t: unknown) => void }) => (
    <button
      type="button"
      onClick={() =>
        onApplyTemplate({ name: 'T', items: [], delivery_time: h.prazo, validity_days: 0 })
      }
    >
      aplicar modelo
    </button>
  ),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

function aplicar(prazo: string) {
  h.prazo = prazo;
  const s = {
    setItems: vi.fn(),
    setDiscountType: vi.fn(),
    setDiscountValue: vi.fn(),
    setNotes: vi.fn(),
    setPaymentTerms: vi.fn(),
    setDeliveryTime: vi.fn(),
    setValidityDays: vi.fn(),
    setValidUntil: vi.fn(),
    handleDeliveryModeChange: vi.fn(),
    handleDeliveryDateChange: vi.fn(),
  };
  render(<QuoteTemplateSelector itemCount={0} s={s} />);
  fireEvent.click(screen.getByTestId('quote-use-template'));
  fireEvent.click(screen.getByText('aplicar modelo'));
  return s;
}

describe('QuoteTemplateSelector — prazo do template', () => {
  it('prazo em dias muda o modo para "prazo" e mantém o valor', () => {
    const s = aplicar('14_dias');
    expect(s.handleDeliveryModeChange).toHaveBeenCalledWith('prazo');
    expect(s.setDeliveryTime).toHaveBeenLastCalledWith('14_dias');
    expect(s.handleDeliveryModeChange.mock.invocationCallOrder[0]).toBeLessThan(
      s.setDeliveryTime.mock.invocationCallOrder.at(-1) ?? 0,
    );
  });

  it('data marcada muda o modo para "data" e preenche o calendário', () => {
    const s = aplicar('date:2026-12-24');
    expect(s.handleDeliveryModeChange).toHaveBeenCalledWith('data');
    expect(s.handleDeliveryDateChange).toHaveBeenCalledWith(new Date('2026-12-24T12:00:00'));
  });

  it('template sem prazo não mexe na entrega', () => {
    const s = aplicar('');
    expect(s.handleDeliveryModeChange).not.toHaveBeenCalled();
  });
});
