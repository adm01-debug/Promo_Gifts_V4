/**
 * Testes — AdminAlertasPage (/admin/alertas).
 * Prova que a tela monta os contadores, mostra o link de ação só onde existe
 * tela, e trata erro de permissão e lista vazia.
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AdminAlertasPage from '@/pages/admin/AdminAlertasPage';
import { mapAlert } from '@/hooks/admin/useSystemAlerts';
import type * as SystemAlertsNS from '@/hooks/admin/useSystemAlerts';

type SystemAlertsModule = typeof SystemAlertsNS;

const useSystemAlertsMock = vi.fn();

vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

vi.mock('@/hooks/admin/useSystemAlerts', async () => {
  const real = await vi.importActual<SystemAlertsModule>('@/hooks/admin/useSystemAlerts');
  return { ...real, useSystemAlerts: () => useSystemAlertsMock() };
});

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

const CRITICO = {
  codigo: 'PRODUCTS_NO_NCM',
  severidade: 'critical',
  mensagem: '73 produtos ativos sem NCM',
  detalhe: '73',
  apurado_em: '2026-12-06T14:23:21.421848Z',
};

const INFO = {
  codigo: 'PRODUCTS_NO_IMAGE',
  severidade: 'info',
  mensagem: '148 produtos ativos sem imagem',
  detalhe: '148',
  apurado_em: '2026-12-06T14:23:21.421848Z',
};

function setup(rows: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) {
  useSystemAlertsMock.mockReturnValue({
    data: rows.map((r) => mapAlert(r as never)),
    isLoading: false,
    error: null,
    isFetching: false,
    ...extra,
  });
  return render(
    <MemoryRouter>
      <AdminAlertasPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useSystemAlertsMock.mockReset();
});

describe('AdminAlertasPage', () => {
  it('conta por gravidade e lista os alertas', () => {
    setup([CRITICO, INFO]);
    expect(screen.getByTestId('page-title-alertas')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-critical')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-warning')).toHaveTextContent('0');
    expect(screen.getByTestId('kpi-info')).toHaveTextContent('1');
    expect(screen.getAllByTestId('alerta-card')).toHaveLength(2);
    expect(screen.getByText('73 produtos ativos sem NCM')).toBeInTheDocument();
  });

  it('mostra link de ação só para o código que tem tela', () => {
    setup([CRITICO, INFO]);
    const links = screen.getAllByRole('link', { name: /resolver/i });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/admin/produtos-sem-foto');
    expect(screen.getByText(/sem tela para resolver/i)).toBeInTheDocument();
  });

  it('rotula a data como apurado, não como detectado', () => {
    setup([CRITICO]);
    expect(screen.getByText(/apurado em/i)).toBeInTheDocument();
    expect(screen.queryByText(/detectado em/i)).not.toBeInTheDocument();
  });

  it('não quebra com dois alertas do mesmo código (SUPPLIER_SYNC_STALE)', () => {
    setup([
      {
        codigo: 'SUPPLIER_SYNC_STALE',
        severidade: 'warning',
        mensagem: 'Fornecedor "Só Marcas" sem sync ha 77.4h',
        detalhe: '2026-12-03 09:02:19.355822+00',
        apurado_em: '2026-12-06T14:23:21.421848Z',
      },
      {
        codigo: 'SUPPLIER_SYNC_STALE',
        severidade: 'warning',
        mensagem: 'Fornecedor "XBZ Brindes" sem sync ha 30.1h',
        detalhe: '2026-12-05 09:02:19.355822+00',
        apurado_em: '2026-12-06T14:23:21.421848Z',
      },
    ]);
    expect(screen.getAllByTestId('alerta-card')).toHaveLength(2);
    expect(screen.getByTestId('kpi-warning')).toHaveTextContent('2');
  });

  it('explica o erro de permissão e cita a migration', () => {
    useSystemAlertsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: { code: '42501', message: 'acesso restrito a administradores' },
      isFetching: false,
    });
    render(
      <MemoryRouter>
        <AdminAlertasPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/não foi possível carregar os alertas/i)).toBeInTheDocument();
    expect(screen.getByText(/20261206150000_fn_system_alerts_list/)).toBeInTheDocument();
  });

  it('mostra estado vazio quando o banco não aponta nada', () => {
    setup([]);
    expect(screen.getByText(/nenhum alerta ativo/i)).toBeInTheDocument();
  });

  it('mostra skeleton enquanto carrega', () => {
    useSystemAlertsMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
      isFetching: true,
    });
    render(
      <MemoryRouter>
        <AdminAlertasPage />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('alerta-card')).not.toBeInTheDocument();
  });
});
