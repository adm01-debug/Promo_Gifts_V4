import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  state: {
    isLoading: false,
    isError: false,
    error: null as Error | null,
    data: null as unknown,
  },
  requeued: [] as string[],
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useAsiaImageQueue', () => ({
  useAsiaImageQueue: () => ({ ...mocks.state, refetch: vi.fn() }),
  useAsiaImageQueueRequeue: () => ({
    mutate: (id: string) => mocks.requeued.push(id),
    isPending: false,
    isError: false,
    isSuccess: false,
    error: null,
  }),
}));

const { default: AdminFilaImagensAsiaPage } = await import(
  '@/pages/admin/AdminFilaImagensAsiaPage'
);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(createElement(AdminFilaImagensAsiaPage), { wrapper });
}

const DADOS = {
  generated_at: '2026-12-06T08:43:30.793388+00:00',
  totais: {
    itens: 61,
    concluidos: 52,
    pendentes: 0,
    enviando: 9,
    com_erro: 0,
    tentativas_total: 14801,
    ultimo_concluido: '2026-06-27T06:31:15.75859+00:00',
  },
  envios_registrados: 21163,
  travados: [
    {
      queue_id: 'q-1',
      sku: 'CJ4025P',
      produto: 'Kit escritório',
      status: 'uploading',
      tentativas: 6745,
      erro: null,
      tipo_imagem: 'main',
      criada_em: '2026-07-30T06:49:00.066236+00:00',
      atualizada_em: '2026-12-06T08:09:00.086409+00:00',
      dias_na_fila: 129,
      usa_cdn_proprio: false,
    },
    {
      queue_id: 'q-2',
      sku: 'BN10P',
      produto: 'Boné com 6 gomos',
      status: 'error',
      tentativas: 34,
      erro: 'sem resposta colhida apos 34 tentativas (teto de 5)',
      tipo_imagem: 'main',
      criada_em: '2026-12-02T06:51:00.143025+00:00',
      atualizada_em: '2026-12-06T08:09:00.086409+00:00',
      dias_na_fila: 4,
      usa_cdn_proprio: false,
    },
  ],
};

beforeEach(() => {
  mocks.state = { isLoading: false, isError: false, error: null, data: DADOS };
  mocks.requeued = [];
});

describe('AdminFilaImagensAsiaPage', () => {
  it('mostra os KPIs e os itens presos apurados no banco', () => {
    renderPage();
    expect(screen.getByTestId('page-title-fila-asia')).toBeInTheDocument();
    expect(screen.getByTestId('fila-asia-kpis')).toBeInTheDocument();
    expect(screen.getByText('14.801')).toBeInTheDocument();
    expect(screen.getByText('21.163')).toBeInTheDocument();
    expect(screen.getAllByTestId('linha-fila-asia')).toHaveLength(2);
    expect(screen.getByText('CJ4025P')).toBeInTheDocument();
    expect(screen.getByText('6.745')).toBeInTheDocument();
    expect(screen.getByText('Com erro')).toBeInTheDocument();
    expect(
      screen.getByText('sem resposta colhida apos 34 tentativas (teto de 5)'),
    ).toBeInTheDocument();
  });

  it('reprocessa o item escolhido', async () => {
    const user = userEvent.setup();
    renderPage();
    const botoes = screen.getAllByRole('button', { name: 'Reprocessar' });
    await user.click(botoes[1]);
    expect(mocks.requeued).toEqual(['q-2']);
  });

  it('mostra vazio quando nada está preso', () => {
    mocks.state = {
      isLoading: false,
      isError: false,
      error: null,
      data: { ...DADOS, travados: [] },
    };
    renderPage();
    expect(
      screen.getByText(
        'Nenhum item preso: toda foto do fornecedor já foi copiada para o nosso servidor.',
      ),
    ).toBeInTheDocument();
  });

  it('mostra erro de permissão e o esqueleto de carregamento', () => {
    mocks.state = {
      isLoading: false,
      isError: true,
      error: new Error('acesso restrito a administradores'),
      data: null,
    };
    const { unmount } = renderPage();
    expect(screen.getByTestId('fila-asia-error')).toBeInTheDocument();
    expect(screen.getByText('acesso restrito a administradores')).toBeInTheDocument();
    unmount();

    mocks.state = { isLoading: true, isError: false, error: null, data: null };
    renderPage();
    expect(screen.getByTestId('fila-asia-loading')).toBeInTheDocument();
  });
});
