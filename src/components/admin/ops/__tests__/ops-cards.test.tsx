import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { connMock, spotMock } = vi.hoisted(() => ({ connMock: vi.fn(), spotMock: vi.fn() }));

vi.mock('@/hooks/admin/useConnectionHealth', () => ({ useConnectionHealth: () => connMock() }));
vi.mock('@/hooks/admin/useSpotHealthLog', () => ({ useSpotHealthLog: () => spotMock() }));

import { ConnectionHealthCard } from '../ConnectionHealthCard';
import { SpotHealthCard } from '../SpotHealthCard';

const base = { isLoading: false, error: null, refetch: vi.fn().mockResolvedValue(undefined) };

beforeEach(() => {
  connMock.mockReset();
  spotMock.mockReset();
});

describe('ConnectionHealthCard', () => {
  it('estado loading', () => {
    connMock.mockReturnValue({ ...base, isLoading: true, data: undefined });
    render(<ConnectionHealthCard />);
    expect(screen.getByText(/Carregando conexões/)).toBeTruthy();
  });

  it('estado erro mostra a mensagem e a dica da migration', () => {
    connMock.mockReturnValue({ ...base, error: new Error('forbidden'), data: undefined });
    render(<ConnectionHealthCard />);
    expect(screen.getByText(/Não foi possível carregar o uso de conexões/)).toBeTruthy();
    expect(screen.getByText(/forbidden/)).toBeTruthy();
  });

  it('estado vazio sem nenhuma captura', () => {
    connMock.mockReturnValue({
      ...base,
      data: { window_minutes: 180, latest_captured_at: null, snapshots: [] },
    });
    render(<ConnectionHealthCard />);
    expect(screen.getByText(/Nenhuma captura de conexões registrada/)).toBeTruthy();
  });

  it('captura antiga mostra "Sem dado recente" e não mostra o KPI', () => {
    connMock.mockReturnValue({
      ...base,
      data: {
        window_minutes: 180,
        latest_captured_at: '2026-10-13T17:10:09Z',
        snapshots: [],
      },
    });
    render(<ConnectionHealthCard />);
    expect(screen.getByRole('status').textContent).toMatch(/Sem dado recente/);
    expect(screen.queryByText('crítico')).toBeNull();
  });

  it('dado recente mostra o uso atual e o estado', () => {
    const now = Date.now();
    const snap = (minAgo: number, pct: number) => ({
      captured_at: new Date(now - minAgo * 60_000).toISOString(),
      total_conns: 80,
      active_conns: 10,
      idle_in_tx_conns: 1,
      max_conns: 100,
      usage_pct: pct,
      top_users: null,
      alert_sent: false,
    });
    connMock.mockReturnValue({
      ...base,
      data: {
        window_minutes: 180,
        latest_captured_at: snap(1, 80).captured_at,
        snapshots: [snap(6, 40), snap(1, 80)],
      },
    });
    render(<ConnectionHealthCard />);
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('crítico')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Uso de conexões/);
  });
});

describe('SpotHealthCard', () => {
  it('estado loading', () => {
    spotMock.mockReturnValue({ ...base, isLoading: true, data: undefined });
    render(<SpotHealthCard />);
    expect(screen.getByText('Carregando...')).toBeTruthy();
  });

  it('estado erro', () => {
    spotMock.mockReturnValue({ ...base, error: new Error('rls'), data: undefined });
    render(<SpotHealthCard />);
    expect(screen.getByText(/Erro ao carregar a saúde do catálogo Spot/)).toBeTruthy();
  });

  it('estado sem registros', () => {
    spotMock.mockReturnValue({ ...base, data: [] });
    render(<SpotHealthCard />);
    expect(screen.getByText(/Sem registros/)).toBeTruthy();
  });

  it.each([
    [100, 'saudável'],
    [85, 'atenção'],
    [50, 'crítico'],
  ])('nota %s mostra badge %s e as notas do último registro', (score, label) => {
    spotMock.mockReturnValue({
      ...base,
      data: [
        {
          check_at: '2026-12-08T09:11:00Z',
          health_score_pct: score,
          notes: '⚠️ 16 produtos sem imagem main',
          missing_cf_id: 0,
          downloading_stuck: 0,
          error_videos: 0,
          active_products: 1220,
          products_with_main: 1204,
        },
        {
          check_at: '2026-12-07T09:11:00Z',
          health_score_pct: 90,
          notes: null,
          missing_cf_id: 0,
          downloading_stuck: 0,
          error_videos: 0,
          active_products: 1220,
          products_with_main: 1204,
        },
      ],
    });
    render(<SpotHealthCard />);
    expect(screen.getByTestId('spot-health-badge').textContent).toBe(label);
    expect(screen.getByText(/16 produtos sem imagem main/)).toBeTruthy();
    expect(screen.getByText(`${score}%`)).toBeTruthy();
  });
});
