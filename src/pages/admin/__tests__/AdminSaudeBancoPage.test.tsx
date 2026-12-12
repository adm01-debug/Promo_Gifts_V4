/**
 * Tela `/admin/saude-banco`. O hook e mockado: o que se trava aqui e o que a
 * tela mostra em cada estado — e, acima de tudo, que ela NAO pinta de verde
 * quando o resumo do banco falhou (`summary_error`).
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SystemHealth } from '@/hooks/admin/useSystemHealth';

interface HookState {
  data: SystemHealth | null;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  error: Error | null;
}

const h = vi.hoisted(() => {
  const state = {
    data: null,
    isLoading: false,
    isError: false,
    isFetching: false,
    error: null,
  } as HookState;
  return { state, refetch: vi.fn() };
});

vi.mock('@/hooks/admin/useSystemHealth', () => ({
  useSystemHealth: () => ({ ...h.state, refetch: h.refetch }),
}));

vi.mock('@/components/seo/PageSEO', () => ({
  PageSEO: () => null,
}));

import AdminSaudeBancoPage from '../AdminSaudeBancoPage';

const SAUDAVEL: SystemHealth = {
  generated_at: '2026-12-06T12:00:00+00:00',
  summary_error: null,
  summary: {
    checks_pass: 9,
    checks_fail: 0,
    checks_total: 9,
    saudavel: true,
    tabelas_sem_rls: 0,
    backups_expostos: 0,
    backups_total: 2,
    variantes_ativas: 20976,
    variantes_com_reposicao: 1197,
    produtos_ativos: 8047,
    produtos_com_ia: 7254,
    produtos_pendentes_ia: 793,
    enriquecimento_pct: 90.1,
    produtos_vendidos_90d: 0,
    faturamento_90d: 0,
    listas_favoritos: 20,
  },
  checks: [
    { nome: 'tabelas_criticas_existem', resultado: '✅ PASS', ok: true },
    { nome: 'rls_coverage_100pct', resultado: '✅ PASS', ok: true },
  ],
};

function tela() {
  return render(
    <MemoryRouter>
      <AdminSaudeBancoPage />
    </MemoryRouter>,
  );
}

describe('AdminSaudeBancoPage', () => {
  beforeEach(() => {
    h.state.data = null;
    h.state.isLoading = false;
    h.state.isError = false;
    h.state.isFetching = false;
    h.state.error = null;
    h.refetch.mockReset();
  });

  it('mostra skeleton enquanto carrega', () => {
    h.state.isLoading = true;
    tela();
    expect(screen.getByTestId('saude-banco-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('tabela-saude-banco')).not.toBeInTheDocument();
  });

  it('mostra erro quando a leitura falha', () => {
    h.state.isError = true;
    h.state.error = new Error('acesso restrito a administradores');
    tela();
    expect(screen.getByTestId('saude-banco-error')).toBeInTheDocument();
    expect(screen.getByText(/acesso restrito/)).toBeInTheDocument();
  });

  it('lista checagens e KPIs quando o banco responde', () => {
    h.state.data = SAUDAVEL;
    tela();
    expect(screen.getByTestId('page-title-saude-banco')).toBeInTheDocument();
    expect(screen.getByTestId('saude-banco-kpis')).toBeInTheDocument();
    expect(screen.getAllByTestId('linha-saude-banco')).toHaveLength(2);
    expect(screen.getByText('tabelas_criticas_existem')).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma falha estrutural')).toBeInTheDocument();
    expect(screen.queryByTestId('saude-banco-summary-error')).not.toBeInTheDocument();
  });

  it('expoe o erro do resumo em vez de fingir que esta tudo certo', () => {
    h.state.data = {
      ...SAUDAVEL,
      summary: null,
      summary_error: '42P01: relation "public._bkp_kit_dims_20260619" does not exist',
      checks: [{ nome: 'indice_parcial_restock', resultado: '❌ FAIL', ok: false }],
    };
    tela();
    expect(screen.getByTestId('saude-banco-summary-error')).toBeInTheDocument();
    expect(screen.getByText(/42P01/)).toBeInTheDocument();
    expect(screen.getByText('1 com falha')).toBeInTheDocument();
    expect(screen.queryByTestId('saude-banco-estoque')).not.toBeInTheDocument();
  });

  it('mostra vazio quando o banco nao devolve checagem', () => {
    h.state.data = { ...SAUDAVEL, checks: [] };
    tela();
    expect(screen.getByTestId('saude-banco-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('tabela-saude-banco')).not.toBeInTheDocument();
  });

  it('botao atualizar chama refetch', async () => {
    const userEvent = (await import('@testing-library/user-event')).default;
    h.state.data = SAUDAVEL;
    tela();
    await userEvent.click(screen.getByTestId('saude-banco-refresh'));
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });
});
