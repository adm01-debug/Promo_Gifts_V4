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
  windows: [] as number[],
}));

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useTelemetryOverview', () => ({
  TELEMETRY_WINDOWS: [1, 7, 30],
  useTelemetryOverview: (days: number) => {
    mocks.windows.push(days);
    return { ...mocks.state, refetch: vi.fn() };
  },
}));

const { default: AdminExperienciaUsuarioPage } = await import(
  '@/pages/admin/AdminExperienciaUsuarioPage'
);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(createElement(AdminExperienciaUsuarioPage), { wrapper });
}

const DADOS = {
  window_days: 7,
  generated_at: '2026-12-06T08:19:33.673547+00:00',
  total_eventos: 3279,
  por_tipo: [
    { event_type: 'performance', total: 1643, sessoes: 1504, last_seen: '2026-12-06T08:18:50Z' },
    { event_type: 'error', total: 12, sessoes: 9, last_seen: '2026-11-20T11:44:24Z' },
  ],
  erros_top: [
    { name: 'TypeError: x is not a function', total: 12, sessoes: 9, last_seen: '2026-11-20T11:44:24Z' },
  ],
  lentas_top: [
    { name: 'Route: /reposicao', amostras: 5, p95_ms: 532441, media_ms: 172968 },
    { name: 'Route: /kit-builder', amostras: 36, p95_ms: 2706, media_ms: 1340 },
  ],
  handoffs: [
    { fonte: 'fromCart', total: 24, last_seen: '2026-12-04T21:23:37Z' },
    { fonte: 'fromUrlParamsSingle', total: 8, last_seen: '2026-12-04T21:23:54Z' },
  ],
};

beforeEach(() => {
  mocks.state = { isLoading: false, isError: false, error: null, data: DADOS };
  mocks.windows = [];
});

describe('AdminExperienciaUsuarioPage', () => {
  it('mostra os KPIs apurados no banco', () => {
    renderPage();
    expect(screen.getByTestId('page-title-experiencia')).toBeInTheDocument();
    expect(screen.getByTestId('experiencia-kpis')).toBeInTheDocument();
    expect(screen.getByText('3.279')).toBeInTheDocument();
    // 24 fromCart + 8 fromUrlParamsSingle
    expect(screen.getByText('32')).toBeInTheDocument();
    // p95 da pagina mais lenta, em segundos
    expect(screen.getAllByText('532.4 s').length).toBeGreaterThan(0);
  });

  it('lista tipos, páginas lentas, erros e origens dos orçamentos', () => {
    renderPage();
    expect(screen.getAllByTestId('linha-tipo')).toHaveLength(2);
    expect(screen.getAllByTestId('linha-lenta')).toHaveLength(2);
    expect(screen.getAllByTestId('linha-erro')).toHaveLength(1);
    expect(screen.getAllByTestId('linha-handoff')).toHaveLength(2);
    expect(screen.getByText('Tempo de carregamento')).toBeInTheDocument();
    expect(screen.getAllByText('Erros').length).toBeGreaterThan(0);
  });

  it('troca a janela de tempo ao clicar', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(mocks.windows[0]).toBe(7);
    await user.click(screen.getByRole('button', { name: '24 horas' }));
    expect(mocks.windows.at(-1)).toBe(1);
    await user.click(screen.getByRole('button', { name: '30 dias' }));
    expect(mocks.windows.at(-1)).toBe(30);
  });

  it('mostra vazio em cada tabela quando a janela não tem dados', () => {
    mocks.state = {
      isLoading: false,
      isError: false,
      error: null,
      data: { ...DADOS, por_tipo: [], erros_top: [], lentas_top: [], handoffs: [] },
    };
    renderPage();
    expect(screen.getByText('Nenhum evento nesta janela.')).toBeInTheDocument();
    expect(screen.getByText('Sem medições de carregamento nesta janela.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum erro registrado nesta janela.')).toBeInTheDocument();
    expect(
      screen.getByText('Nenhum orçamento iniciado por carrinho ou link nesta janela.'),
    ).toBeInTheDocument();
  });

  it('mostra erro de permissão e o esqueleto de carregamento', () => {
    mocks.state = {
      isLoading: false,
      isError: true,
      error: new Error('permission denied for table frontend_telemetry'),
      data: null,
    };
    const { unmount } = renderPage();
    expect(screen.getByTestId('experiencia-error')).toBeInTheDocument();
    expect(
      screen.getByText('permission denied for table frontend_telemetry'),
    ).toBeInTheDocument();
    unmount();

    mocks.state = { isLoading: true, isError: false, error: null, data: null };
    renderPage();
    expect(screen.getByTestId('experiencia-loading')).toBeInTheDocument();
  });
});
