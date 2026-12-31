import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuoteSendToClientButton } from '../QuoteSendToClientButton';

const registrarEnvioAoCliente = vi.fn();
vi.mock('@/services/quoteService', () => ({
  quoteService: {
    registrarEnvioAoCliente: (...args: unknown[]) => registrarEnvioAoCliente(...args),
  },
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => toastError(...args),
    success: (...args: unknown[]) => toastSuccess(...args),
  },
}));

describe('QuoteSendToClientButton — registra o envio ao cliente', () => {
  beforeEach(() => {
    registrarEnvioAoCliente.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
  });

  it.each(['pending', 'sent', 'viewed'] as const)('oferece WhatsApp e e-mail em %s', (status) => {
    render(<QuoteSendToClientButton quoteId="q1" status={status} />);
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /E-mail/ })).toBeEnabled();
  });

  it('não aparece em rascunho', () => {
    const { container } = render(<QuoteSendToClientButton quoteId="q1" status="draft" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('registra o envio pelo WhatsApp e avisa o sucesso', async () => {
    registrarEnvioAoCliente.mockResolvedValue('envio-1');
    const onSent = vi.fn();
    render(<QuoteSendToClientButton quoteId="q1" status="pending" onSent={onSent} />);

    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }));

    await waitFor(() => expect(registrarEnvioAoCliente).toHaveBeenCalledWith('q1', 'pending', 'whatsapp'));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(toastError).not.toHaveBeenCalled();
  });

  it('mostra o erro e não avisa sucesso quando o banco recusa', async () => {
    registrarEnvioAoCliente.mockRejectedValue(new Error('sem permissão'));
    const onSent = vi.fn();
    render(<QuoteSendToClientButton quoteId="q1" status="sent" onSent={onSent} />);

    fireEvent.click(screen.getByRole('button', { name: /E-mail/ }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('sem permissão'));
    expect(onSent).not.toHaveBeenCalled();
  });
});
