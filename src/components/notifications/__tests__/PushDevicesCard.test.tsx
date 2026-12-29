import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PushDevicesCard } from '../PushDevicesCard';
import { useWebPush } from '@/hooks/ui/useWebPush';

vi.mock('@/hooks/ui/useWebPush', () => ({ useWebPush: vi.fn() }));

const actions = {
  activate: { mutate: vi.fn(), isPending: false },
  remove: { mutate: vi.fn(), isPending: false },
  test: { mutate: vi.fn(), isPending: false },
  saveQuiet: { mutate: vi.fn(), isPending: false },
};

const device = {
  id: 'd1',
  label: 'Chrome em Windows',
  endpoint: 'https://fcm.googleapis.com/x',
  created_at: '2026-12-27T12:00:00Z',
  last_success_at: null,
};

function mount(data: unknown, support = 'supported') {
  vi.mocked(useWebPush).mockReturnValue({
    ...actions,
    support,
    query: { data, isError: false, refetch: vi.fn() },
  } as unknown as ReturnType<typeof useWebPush>);
  render(<PushDevicesCard />);
}

beforeEach(() => vi.clearAllMocks());

describe('PushDevicesCard', () => {
  it('sem banco ou chave mostra que ainda não está disponível', () => {
    mount({ available: false });

    expect(screen.getByText('Ainda não disponível.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('ativa só no clique', () => {
    mount({ available: true, publicKey: 'chave', devices: [], thisEndpoint: null });
    expect(actions.activate.mutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ativar neste aparelho' }));

    expect(actions.activate.mutate).toHaveBeenCalledWith('chave');
  });

  it('lista os aparelhos com teste e remoção', () => {
    mount({
      available: true,
      publicKey: 'chave',
      devices: [device],
      thisEndpoint: device.endpoint,
    });

    expect(screen.queryByRole('button', { name: 'Ativar neste aparelho' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    expect(actions.test.mutate).toHaveBeenCalledWith(device);
    expect(actions.remove.mutate).toHaveBeenCalledWith(device);
  });

  it('explica a instalação no iPhone', () => {
    mount({ available: true, publicKey: 'chave', devices: [] }, 'ios-needs-install');

    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ativar neste aparelho' })).not.toBeInTheDocument();
  });
});
