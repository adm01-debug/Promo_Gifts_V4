/**
 * "Agora não" preserva o rascunho mesmo que o autosave regrave ou apague a chave principal.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuoteDraftRecovery } from '../QuoteDraftRecovery';
import { quoteDraftKey } from '@/hooks/quotes/quoteDraftApply';
import { mesclarComBaseRestaurada } from '@/hooks/quotes/restoredDraftBase';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

const KEY = quoteDraftKey('q1');
const RESERVA = `${KEY}:reserva`;

function tela() {
  const fn = () => vi.fn();
  return {
    quoteId: 'q1',
    isEditMode: true,
    clientId: '',
    contactId: '',
    companyInfo: null,
    contactInfo: null,
    deliveryDate: undefined,
    deliveryMode: 'prazo' as const,
    deliveryTime: '',
    discountType: 'percent' as const,
    discountValue: 0,
    estimatedDeliveryDays: null,
    freightMixMode: 'misturar' as const,
    items: [],
    negotiationMarkup: 0,
    notes: '',
    paymentMethod: '',
    paymentTerms: '',
    shippingCost: 0,
    shippingType: '',
    showFreightPlanToClient: false,
    validityDays: '7',
    validUntil: '',
    setClientId: fn(),
    setContactId: fn(),
    setCompanyInfo: fn(),
    setContactInfo: fn(),
    setItems: fn(),
    setDiscountType: fn(),
    setDiscountValue: fn(),
    setNegotiationMarkup: fn(),
    setPaymentMethod: fn(),
    setPaymentTerms: fn(),
    setDeliveryTime: fn(),
    setEstimatedDeliveryDays: fn(),
    setFreightMixMode: fn(),
    setShowFreightPlanToClient: fn(),
    setShippingType: fn(),
    setShippingCost: fn(),
    setValidUntil: fn(),
    setValidityDays: fn(),
    setNotes: fn(),
    handleDeliveryModeChange: fn(),
    handleDeliveryDateChange: fn(),
  };
}

function gravar(notes: string) {
  localStorage.setItem(
    KEY,
    JSON.stringify({ data: { notes }, savedAt: '2026-11-17T10:00:00.000Z', version: 1 }),
  );
}

beforeEach(() => localStorage.clear());

describe('QuoteDraftRecovery — cópia de reserva', () => {
  it('o rascunho volta a ser oferecido depois de "Agora não" e de o autosave mexer na chave', async () => {
    gravar('combinado com o cliente');
    const primeira = render(<QuoteDraftRecovery s={tela()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    primeira.unmount();
    localStorage.removeItem(KEY); // o que o autosave faz ao sair da tela

    const s = tela();
    render(<QuoteDraftRecovery s={s} />);
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar alterações' }));

    expect(s.setNotes).toHaveBeenCalledWith('combinado com o cliente');
    expect(localStorage.getItem(RESERVA)).toBeNull();
  });

  it('"Descartar" apaga também a reserva', async () => {
    gravar('x');
    render(<QuoteDraftRecovery s={tela()} />);
    expect(localStorage.getItem(RESERVA)).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(localStorage.getItem(RESERVA)).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('ao sair da tela a base restaurada é esquecida', async () => {
    gravar('x');
    const { unmount } = render(<QuoteDraftRecovery s={tela()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar alterações' }));
    expect(mesclarComBaseRestaurada(KEY, {})).toEqual({ notes: 'x' });

    unmount();
    expect(mesclarComBaseRestaurada(KEY, {})).toEqual({});
  });
});
