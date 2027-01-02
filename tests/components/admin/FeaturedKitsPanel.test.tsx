import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeaturedKitsPanel } from '@/components/admin/kit-templates/FeaturedKitsPanel';
import type { KitTemplateRow } from '@/hooks/kit-builder/useKitTemplates';

const db = vi.hoisted(() => ({
  ids: [] as string[],
  rpcError: null as { code: string; message: string } | null,
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () =>
          Promise.resolve({ data: db.ids.map((id) => ({ template_id: id })), error: null }),
      }),
    }),
    rpc: (name: string, args: { p_template_ids: string[]; p_expected_ids: string[] }) => {
      db.rpc(name, args);
      if (!db.rpcError) db.ids = args.p_template_ids;
      return Promise.resolve({ error: db.rpcError });
    },
  },
}));

const templates = ['A', 'B', 'C'].map(
  (id) => ({ id, name: `Kit ${id}`, is_active: true }) as KitTemplateRow,
);

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeaturedKitsPanel templates={templates} />
    </QueryClientProvider>,
  );
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const order = () =>
  within(screen.getByRole('list', { name: /na ordem da vitrine/i }))
    .getAllByRole('listitem')
    .map((li) => li.textContent?.match(/Kit \w/)?.[0]);
const save = () => screen.getByRole('button', { name: 'Salvar destaques' });

describe('FeaturedKitsPanel', () => {
  beforeEach(() => {
    db.ids = [];
    db.rpcError = null;
    db.rpc.mockClear();
  });

  it('salva C, A, B e lê a mesma ordem depois de recarregar', async () => {
    const first = renderPanel();
    expect(await screen.findByText(/Nenhum kit em destaque/)).toBeInTheDocument();
    ['Destacar Kit A', 'Destacar Kit B', 'Destacar Kit C', 'Subir Kit C', 'Subir Kit C'].forEach(
      click,
    );
    fireEvent.click(save());
    await waitFor(() => expect(save()).toBeDisabled());
    expect(db.rpc).toHaveBeenCalledWith('set_kit_templates_featured', {
      p_template_ids: ['C', 'A', 'B'],
      p_expected_ids: [],
    });

    first.unmount();
    renderPanel();
    await screen.findByRole('list', { name: /na ordem da vitrine/i });
    expect(order()).toEqual(['Kit C', 'Kit A', 'Kit B']);

    click('Remover Kit A dos destaques');
    fireEvent.click(save());
    await waitFor(() => expect(db.ids).toEqual(['C', 'B']));
  });

  it('mantém a seleção na tela quando o salvar falha', async () => {
    db.rpcError = { code: '08006', message: 'network' };
    renderPanel();
    await screen.findByText(/Nenhum kit em destaque/);
    click('Destacar Kit B');
    fireEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Sua seleção continua na tela');
    expect(order()).toEqual(['Kit B']);
    expect(save()).toBeEnabled();
  });

  it('pede para recarregar quando outra pessoa alterou a lista', async () => {
    db.rpcError = { code: 'PT409', message: 'mudou' };
    renderPanel();
    await screen.findByText(/Nenhum kit em destaque/);
    click('Destacar Kit B');
    fireEvent.click(save());
    await screen.findByText(/Outra pessoa alterou os destaques/);
    db.ids = ['C'];
    click('Recarregar lista');
    await waitFor(() => expect(order()).toEqual(['Kit C']));
  });
});
