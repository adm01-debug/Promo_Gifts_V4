/** O colega convidado encontra o kit na biblioteca, com o que a permissão dele deixa fazer. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  resposta: { data: [] as unknown, error: null as unknown },
  from: vi.fn(),
  eq: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      h.from(tabela);
      return {
        select: () => ({
          eq: (...args: unknown[]) => {
            h.eq(...args);
            return { returns: () => Promise.resolve(h.resposta) };
          },
        }),
      };
    },
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'eu' } }) }));

import type { CustomKitRow } from '@/hooks/kit-builder/useCustomKitPersistence';
import { SharedKitsPanel } from '../SharedKitsPanel';

const kit = (id: string, extra = {}) => ({
  id,
  name: `Kit ${id}`,
  status: 'ready',
  updated_at: '2026-12-20T10:00:00Z',
  ...extra,
});

function abrir() {
  const acoes = { onOpen: vi.fn(), onDuplicate: vi.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SharedKitsPanel
        toCard={(k: CustomKitRow) => ({
          id: k.id,
          name: k.name,
          color: '#000',
          icon: 'Package',
          totalPrice: 10,
          itemsCount: 1,
        })}
        isBusy={false}
        {...acoes}
      />
    </QueryClientProvider>,
  );
  return acoes;
}

describe('SharedKitsPanel', () => {
  beforeEach(() => {
    h.from.mockClear();
    h.eq.mockClear();
    h.resposta = { data: [], error: null };
  });

  it('quem edita abre o kit; quem só vê duplica', async () => {
    h.resposta.data = [
      { permission: 'edit', kit: kit('A') },
      { permission: 'view', kit: kit('B') },
    ];
    const { onOpen, onDuplicate } = abrir();

    expect(await screen.findByText('Kit A')).toBeInTheDocument();
    expect(h.from).toHaveBeenCalledWith('kit_collaborators');
    expect(h.eq).toHaveBeenCalledWith('user_id', 'eu');
    expect(screen.getByText('Somente leitura')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /abrir kit/i }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'A' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Duplicar' })[1]!);
    expect(onDuplicate).toHaveBeenCalledWith(expect.objectContaining({ id: 'B' }));
  });

  it('esconde kit excluído ou arquivado pelo dono', async () => {
    h.resposta.data = [
      { permission: 'edit', kit: null },
      { permission: 'edit', kit: kit('C', { status: 'archived' }) },
    ];
    abrir();
    expect(await screen.findByText('Nenhum kit compartilhado com você')).toBeInTheDocument();
  });

  it('falha de leitura oferece nova tentativa', async () => {
    h.resposta = { data: null, error: { message: 'sem rede' } };
    abrir();
    expect(await screen.findByText(/Não foi possível carregar os kits/)).toBeInTheDocument();
  });
});
