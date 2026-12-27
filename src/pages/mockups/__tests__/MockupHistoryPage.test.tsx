import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { builder, deleteMock, restoreMock, auth } = vi.hoisted(() => {
  const queryBuilder: Record<string, unknown> = {};
  const authState: { user: { id: string } | null } = { user: { id: 'user-1' } };
  return { builder: queryBuilder, deleteMock: vi.fn(), restoreMock: vi.fn(), auth: authState };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(() => builder) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock('@/hooks/mockup/mockupGenerationService', () => ({
  deleteMockupFromDb: (...a: unknown[]) => deleteMock(...a),
  // P0 #5: a página re-assina mockup_url na leitura; o teste não cobre o bucket
  // privado, então devolve o valor como veio (equivalente a "assinatura ok").
  resolveMockupFieldUrl: (v: string | null | undefined) => Promise.resolve(v ?? null),
}));
vi.mock('@/hooks/mockup/mockupTrash', () => ({
  restoreMockupFromDb: (...a: unknown[]) => restoreMock(...a),
}));
vi.mock('@/hooks/common', () => ({ useDebounce: (v: string) => v }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/dev/DiagnosticProfiler', () => ({
  DiagnosticProfiler: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/loading/ModernSkeletons', () => ({ MockupHistorySkeleton: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from 'sonner';
import MockupHistoryPage from '../MockupHistoryPage';

const row = {
  id: 'm-1',
  product_name: 'Caneta',
  product_sku: 'CN1',
  technique_name: 'Laser',
  area_name: 'Frente',
  area_config: {},
  mockup_url: null,
  created_at: '2026-01-01T00:00:00Z',
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={qc}>
      <MockupHistoryPage />
    </QueryClientProvider>
  );
  const utils = render(tree());
  return { ...utils, rerenderPage: () => utils.rerender(tree()) };
}

describe('MockupHistoryPage', () => {
  beforeEach(() => {
    deleteMock.mockReset().mockResolvedValue(undefined);
    auth.user = { id: 'user-1' };
    vi.mocked(toast.error).mockClear();
    restoreMock.mockReset().mockResolvedValue(undefined);
    for (const k of ['select', 'is', 'not', 'eq', 'gte', 'order', 'range', 'or']) {
      builder[k] = vi.fn(() => builder);
    }
    builder.then = (resolve: (v: unknown) => unknown) =>
      resolve({ data: [row], error: null, count: 1 });
  });

  it('filtra a consulta pelo user_id do usuário logado', async () => {
    renderPage();
    await screen.findByText('Caneta');
    expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('excluir abre confirmação e só chama deleteMockupFromDb após confirmar', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('mockup-history-delete-btn'));
    expect(await screen.findByText('Excluir mockup?')).toBeInTheDocument();
    expect(deleteMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith('m-1', 'user-1'));
  });

  it('a aba Lixeira lista os excluídos e restaura sem oferecer download', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Caneta');
    await user.click(screen.getByRole('tab', { name: 'Lixeira' }));

    await user.click(await screen.findByTestId('mockup-history-restore-btn'));

    expect(builder.not).toHaveBeenCalledWith('deleted_at', 'is', null);
    expect(screen.queryByTestId('mockup-history-download-btn')).not.toBeInTheDocument();
    await waitFor(() => expect(restoreMock).toHaveBeenCalledWith('m-1', 'user-1'));
  });

  it('cancelar não exclui', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('mockup-history-delete-btn'));
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('sessão expirada com o diálogo aberto: avisa, fecha e não exclui', async () => {
    const user = userEvent.setup();
    const { rerenderPage } = renderPage();
    await user.click(await screen.findByTestId('mockup-history-delete-btn'));
    expect(await screen.findByText('Excluir mockup?')).toBeInTheDocument();
    auth.user = null;
    rerenderPage();
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Sessão expirada/)),
    );
    await waitFor(() => expect(screen.queryByText('Excluir mockup?')).not.toBeInTheDocument());
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('excluir o último item da última página volta para uma página válida', async () => {
    // 21 linhas / pageSize 20 = 2 páginas; a página 2 tem 1 item.
    const rows = Array.from({ length: 21 }, (_, i) => ({ ...row, id: `m-${i + 1}` }));
    let total = rows.length;
    builder.range = vi.fn((from: number, to: number) => {
      builder.then = (resolve: (v: unknown) => unknown) =>
        resolve({ data: rows.slice(from, to + 1), error: null, count: total });
      return builder;
    });
    deleteMock.mockImplementation(() => {
      rows.pop();
      total = rows.length;
      return Promise.resolve();
    });

    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Página 1 de 2');

    // A paginação é o último par de botões do DOM (próxima página é o último).
    const botoes = screen.getAllByRole('button');
    await user.click(botoes[botoes.length - 1]);
    await screen.findByText('Página 2 de 2');
    expect(screen.getAllByTestId('mockup-history-item')).toHaveLength(1);

    // Exclui o único item da página 2: o total cai para 20 (1 página).
    await user.click(screen.getByTestId('mockup-history-delete-btn'));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Excluir' }),
    );

    // Sem a reconciliação a página 2 continuaria selecionada e a tabela ficaria vazia.
    await waitFor(() => expect(screen.getAllByTestId('mockup-history-item')).toHaveLength(20));
    expect(screen.queryByText('Página 2 de 2')).toBeNull();
  });

  it('busca com vírgula, parênteses e % não vaza para o filtro .or()', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Caneta');
    await user.type(screen.getByPlaceholderText(/Buscar/), 'a,b(c)%d');
    await waitFor(() => expect(builder.or).toHaveBeenCalled());
    const arg = (builder.or as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as string;
    expect(arg).toBe(
      'product_name.ilike.%abcd%,product_sku.ilike.%abcd%,technique_name.ilike.%abcd%',
    );
  });

  it('filtra cliente e período na consulta ao servidor', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Caneta');
    await user.type(screen.getByLabelText('Filtrar por cliente'), 'acme');
    await waitFor(() =>
      expect(builder.or).toHaveBeenLastCalledWith(
        'client_name.ilike.%acme%,area_config->>clientName.ilike.%acme%',
      ),
    );
    await user.click(screen.getByRole('tab', { name: '7 dias' }));
    await waitFor(() => expect(builder.gte).toHaveBeenCalledWith('created_at', expect.any(String)));
  });

  it('amplia o mockup e alterna entre a imagem e a ficha', async () => {
    builder.then = (resolve: (v: unknown) => unknown) =>
      resolve({
        data: [{ ...row, mockup_url: 'https://x/img.png', layout_url: 'https://x/ficha.jpg' }],
        error: null,
        count: 1,
      });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Ampliar mockup de Caneta' }));
    expect(screen.getByAltText('Imagem de Caneta')).toHaveAttribute('src', 'https://x/img.png');
    await user.click(screen.getByRole('tab', { name: 'Ficha' }));
    expect(screen.getByAltText('Ficha de Caneta')).toHaveAttribute('src', 'https://x/ficha.jpg');
  });

  it('lista só as colunas usadas, sem o area_config inteiro', async () => {
    renderPage();
    await waitFor(() => expect(builder.select).toHaveBeenCalled());
    const columns = String(vi.mocked(builder.select).mock.calls[0]?.[0]);
    expect(columns).not.toContain('*');
    expect(columns).not.toMatch(/(^|, )area_config(,|$)/);
    expect(columns).toContain('cfg_logo_width:area_config->logoWidth');
  });

  it('busca por SKU com ponto mantém o ponto, entre aspas', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Caneta');
    await user.type(screen.getByPlaceholderText(/Buscar/), '94297-7.1');
    await waitFor(() =>
      expect(builder.or).toHaveBeenLastCalledWith(
        'product_name.ilike."%94297-7.1%",product_sku.ilike."%94297-7.1%",technique_name.ilike."%94297-7.1%"',
      ),
    );
  });
});
