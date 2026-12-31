import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { registrar, mudarStatus, email } = vi.hoisted(() => ({
  registrar: vi.fn(),
  mudarStatus: vi.fn(),
  email: vi.fn(),
}));
vi.mock('@/services/quoteService', () => ({
  quoteService: { registrarEnvioAoCliente: registrar, updateQuoteStatus: mudarStatus },
}));
vi.mock('@/hooks/common/useTransactionalEmail', () => ({ sendTransactionalEmail: email }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from 'sonner';
import type { Quote, QuoteItem } from '@/hooks/quotes';
import { QuoteSendToClientButton } from '../QuoteSendToClientButton';

const quote = {
  id: 'q-1',
  quote_number: '10/26',
  status: 'pending',
  total: 4000,
  valid_until: '2027-01-10',
  client_name: 'Maria',
  client_email: 'maria@empresa.com',
  client_phone: '11988887777',
} as unknown as Quote;
const items = [{ product_name: 'Caneca', quantity: 100, unit_price: 40 }] as unknown as QuoteItem[];

const onSent = vi.fn();
const enviar = (patch: Partial<Quote> = {}) => {
  render(<QuoteSendToClientButton quote={{ ...quote, ...patch }} items={items} onSent={onSent} />);
  fireEvent.click(screen.getByTestId('quote-send-client'));
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
};

describe('QuoteSendToClientButton', () => {
  const aba = { opener: {}, location: { href: '' }, close: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    aba.location.href = '';
    vi.spyOn(window, 'open').mockReturnValue(aba as unknown as Window);
    registrar.mockResolvedValue('envio-1');
    mudarStatus.mockResolvedValue(undefined);
    email.mockResolvedValue({ success: true });
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(['draft', 'pending_approval', 'approved', 'expired'])('não aparece em %s', (status) => {
    render(
      <QuoteSendToClientButton
        quote={{ ...quote, status: status as Quote['status'] }}
        items={items}
      />,
    );
    expect(screen.queryByTestId('quote-send-client')).toBeNull();
  });

  it('abre o Zapp com a mensagem pronta, manda o e-mail e registra os dois canais', async () => {
    enviar();
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const texto = new URL(aba.location.href).searchParams.get('texto') ?? '';
    expect(texto).toContain('100 x Caneca');
    expect(texto).toContain('R$ 4.000,00');
    expect(texto).toContain('Válido até 10/01/2027');
    expect(email).toHaveBeenCalledTimes(1);
    expect(email.mock.calls[0][0]).toMatchObject({
      recipient_email: 'maria@empresa.com',
      data: { total: '4.000,00' },
    });
    expect(registrar.mock.calls).toEqual([
      ['q-1', 'whatsapp'],
      ['q-1', 'email'],
    ]);
  });

  it('muda o status sem o e-mail automático, que sairia repetido ou sem ter sido pedido', async () => {
    enviar({ client_email: null as unknown as string });
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(mudarStatus).toHaveBeenCalledWith('q-1', 'sent', { avisarCliente: false });
    expect(email).not.toHaveBeenCalled();
    expect(registrar.mock.calls).toEqual([['q-1', 'whatsapp']]);
  });

  it('reenvio não mexe no status', async () => {
    enviar({ status: 'viewed' as Quote['status'] });
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(mudarStatus).not.toHaveBeenCalled();
  });

  it('trava do banco: nada chega ao cliente e nada é registrado', async () => {
    mudarStatus.mockRejectedValue(new Error('Desconto sem aprovação'));
    enviar();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(aba.location.href).toBe('');
    expect(aba.close).toHaveBeenCalled();
    expect(email).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('e-mail que falha não é registrado como enviado', async () => {
    email.mockResolvedValue({ success: false });
    enviar({ client_phone: null as unknown as string });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(registrar).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('registro que falha depois do envio diz que a mensagem saiu e fecha a janela', async () => {
    registrar.mockRejectedValue(new Error('x'));
    enviar();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'A mensagem saiu, mas o envio não foi registrado.',
        expect.anything(),
      ),
    );
    expect(onSent).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
  });

  it('pop-up bloqueado: avisa e não muda nada', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    enviar();
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('pop-ups'));
    expect(mudarStatus).not.toHaveBeenCalled();
  });
});
