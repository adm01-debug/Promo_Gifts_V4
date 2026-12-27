import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MissingDimensionsNotice } from '../MissingDimensionsNotice';

const h = vi.hoisted(() => ({
  auth: { user: { id: 'vendedor-1' }, isAdmin: false },
  roles: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => h.auth }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ in: h.roles }) }), rpc: h.rpc },
}));

const product = { id: 'prod-1', name: 'Caneca', sku: 'CAN-1' };
const view = () =>
  render(
    <MemoryRouter>
      <MissingDimensionsNotice product={product} />
    </MemoryRouter>,
  );

describe('MissingDimensionsNotice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    h.auth.isAdmin = false;
    h.roles.mockResolvedValue({
      data: [
        { user_id: 'adm-1', role: 'admin' },
        { user_id: 'dev-1', role: 'dev' },
      ],
      error: null,
    });
    h.rpc.mockResolvedValue({ data: 'n-1', error: null });
  });

  it('vendedor envia o pedido a quem cuida do cadastro e não repete', async () => {
    const { unmount } = view();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir cadastro das medidas' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pedido enviado' })).toBeDisabled(),
    );
    expect(h.rpc).toHaveBeenCalledTimes(1);
    expect(h.rpc).toHaveBeenCalledWith(
      'fn_notify_user',
      expect.objectContaining({
        _target_user_id: 'adm-1',
        _action_url: '/admin/cadastros/produto/prod-1',
      }),
    );

    unmount();
    view();
    expect(screen.getByRole('button', { name: 'Pedido enviado' })).toBeDisabled();
  });

  it('falha no envio deixa tentar de novo', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir cadastro das medidas' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pedir cadastro das medidas' })).toBeEnabled(),
    );
  });

  it('administrador vai direto para a ficha do produto', () => {
    h.auth.isAdmin = true;
    view();
    expect(screen.getByRole('link', { name: 'Completar cadastro' })).toHaveAttribute(
      'href',
      '/admin/cadastros/produto/prod-1',
    );
  });
});
