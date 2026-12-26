import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { addDays, format } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, email, invoke } = vi.hoisted(() => ({
  rpc: vi.fn(),
  email: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/hooks/common/useTransactionalEmail', () => ({ sendTransactionalEmail: email }));
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: invoke,
  newIdempotencyKey: () => 'k',
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: { full_name: 'Ana' } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import { toast } from 'sonner';
import type { Quote, QuoteItem } from '@/hooks/quotes';
import { QuoteSendToClientButton } from '../QuoteSendToClientButton';

const quote = {
  id: 'q-1',
  quote_number: '10/26',
  status: 'pending',
  total: 4000,
  valid_until: format(addDays(new Date(), 5), 'yyyy-MM-dd'),
  client_name: 'Maria',
  client_email: 'maria@empresa.com',
  client_phone: null,
} as unknown as Quote;
const items = [
  { product_name: 'Caneca', quantity: 100, unit_price: 40, personalizations: [] },
] as unknown as QuoteItem[];

const onSent = vi.fn();
const renderButton = (patch: Partial<Quote> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <QuoteSendToClientButton quote={{ ...quote, ...patch }} items={items} onSent={onSent} />
    </QueryClientProvider>,
  );
const openAndSend = async () => {
  fireEvent.click(screen.getByTestId('quote-send-client'));
  fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
};

describe('Enviar ao cliente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invoke.mockResolvedValue({ data: null, error: { message: 'fora do ar' } });
    rpc.mockResolvedValue({ data: { ok: true, aviso_champions: 'guardado' }, error: null });
    email.mockResolvedValue({ success: true });
  });

  it.each(['draft', 'pending_approval', 'approved', 'expired'])('não aparece em %s', (status) => {
    renderButton({ status: status as Quote['status'] });
    expect(screen.queryByTestId('quote-send-client')).toBeNull();
  });

  it('confere as travas, manda o e-mail e só então registra', async () => {
    renderButton();
    await openAndSend();
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(rpc.mock.calls.map((c) => c[1].p_simular)).toEqual([true, false]);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_quote_id: 'q-1', p_canais: ['email'] });
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(email.mock.invocationCallOrder[0]);
    expect(email.mock.invocationCallOrder[0]).toBeLessThan(rpc.mock.invocationCallOrder[1]);
    expect(email.mock.calls[0][0].data).toMatchObject({ total: '4.000,00', seller_name: 'Ana' });
    expect(onSent.mock.calls[0][0]).toMatchObject({ status: 'sent' });
    // cópia no Champions falhou (mock fora do ar): avisa sem desfazer o envio
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        'O Champions não recebeu a cópia do orçamento',
        expect.anything(),
      ),
    );
  });

  it('trava do banco impede o e-mail e mostra o motivo', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '23514', message: 'A validade desta proposta venceu.' },
    });
    renderButton();
    await openAndSend();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Envio não concluído', {
        description: 'A validade desta proposta venceu.',
      }),
    );
    expect(email).not.toHaveBeenCalled();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('registro que falha depois do envio não diz que a mensagem não saiu', async () => {
    rpc
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValue({ data: null, error: { message: 'x' } });
    renderButton();
    await openAndSend();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'A mensagem saiu, mas o envio não foi registrado',
        expect.anything(),
      ),
    );
    expect(email).toHaveBeenCalledTimes(1);
  });

  it('e-mail que falha não é registrado como enviado', async () => {
    email.mockResolvedValue({ success: false, error: 'x' });
    renderButton();
    await openAndSend();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(onSent).not.toHaveBeenCalled();
  });

  it('sem as cadências do Champions avisa e segue com a padrão', async () => {
    renderButton();
    fireEvent.click(screen.getByTestId('quote-send-client'));
    expect(await screen.findByText(/O envio segue com a padrão/)).toBeInTheDocument();
    expect(screen.getByText('Padrão da casa')).toBeInTheDocument();
  });
});
