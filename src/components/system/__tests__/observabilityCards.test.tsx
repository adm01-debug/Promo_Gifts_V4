/**
 * Cartões de observabilidade de /admin/status: estados loading / erro (com retry) / vazio / dados.
 * Os hooks são trocados por respostas fixas; a classificação por emoji e os filtros são os reais.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Q = {
  data?: unknown;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
  isRefetching: boolean;
};

const h = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
}));

const q = (over: Partial<Q>): Q => ({
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  isRefetching: false,
  ...over,
});

vi.mock('@/hooks/admin/useImageQualityReport', () => ({
  useImageQualityReport: () => h.state.image,
}));
vi.mock('@/hooks/admin/useVideoHealth', () => ({ useVideoHealth: () => h.state.video }));
vi.mock('@/hooks/admin/useImageCoverageTrend', () => ({
  useImageCoverageTrend: () => h.state.trend,
}));
vi.mock('@/hooks/admin/usePipelineKnownIssues', () => ({
  usePipelineKnownIssues: () => h.state.issues,
}));
vi.mock('@/hooks/admin/usePipelineHealthHistory', () => ({
  usePipelineHealthHistory: () => h.state.history,
}));
vi.mock('@/hooks/admin/useCiVitality', () => ({ useCiVitality: () => h.state.vitality }));

import { CiVitalityCard } from '../CiVitalityCard';
import { ImageCoverageTrendCard } from '../ImageCoverageTrendCard';
import { ImageQualityCard, VideoHealthCard } from '../MediaHealthCard';
import { PipelineHealthHistoryCard } from '../PipelineHealthHistoryCard';
import { PipelineKnownIssuesCard } from '../PipelineKnownIssuesCard';

beforeEach(() => {
  h.state = {};
});

describe('ImageQualityCard', () => {
  it('loading mostra skeleton', () => {
    h.state.image = q({ isLoading: true });
    render(<ImageQualityCard />);
    expect(screen.getByTestId('media-health-loading')).toBeInTheDocument();
  });

  it('erro mostra mensagem e Tentar de novo chama refetch', () => {
    const refetch = vi.fn();
    h.state.image = q({ isError: true, error: new Error('falhou'), refetch });
    render(<ImageQualityCard />);
    expect(screen.getByRole('alert')).toHaveTextContent('falhou');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('vazio', () => {
    h.state.image = q({ data: [] });
    render(<ImageQualityCard />);
    expect(screen.getByText('Nenhuma verificação retornada.')).toBeInTheDocument();
  });

  it('dados: mostra o texto do banco e classifica o selo pelo emoji', () => {
    h.state.image = q({
      data: [
        {
          check_name: 'Imagens abaixo do mínimo (800px)',
          status: '❌ PROBLEMA',
          details: '71936 imagens',
        },
        { check_name: 'Imagens grandes', status: '✅ OK', details: '0 imagens' },
      ],
    });
    render(<ImageQualityCard />);
    expect(screen.getByText('❌ PROBLEMA').className).toContain('text-destructive');
    expect(screen.getByText('✅ OK').className).toContain('text-primary');
    expect(screen.getByText('71936 imagens')).toBeInTheDocument();
  });
});

describe('VideoHealthCard', () => {
  it('agrupa por categoria e destaca grupo com problema', () => {
    h.state.video = q({
      data: [
        {
          categoria: 'CLOUDFLARE',
          worst: 'problem',
          rows: [{ categoria: 'CLOUDFLARE', metrica: 'Vídeos com erro', valor: '3', status: '❌' }],
        },
        {
          categoria: 'GERAL',
          worst: 'info',
          rows: [{ categoria: 'GERAL', metrica: 'Total de vídeos', valor: '914', status: '📊' }],
        },
      ],
    });
    render(<VideoHealthCard />);
    expect(screen.getByTestId('video-health-CLOUDFLARE')).toHaveTextContent('problema');
    expect(screen.getByTestId('video-health-GERAL')).toHaveTextContent('Total de vídeos');
    expect(screen.getByTestId('video-health-GERAL')).not.toHaveTextContent('problema');
  });

  it('vazio e loading', () => {
    h.state.video = q({ data: [] });
    const { unmount } = render(<VideoHealthCard />);
    expect(screen.getByText('Nenhuma métrica retornada.')).toBeInTheDocument();
    unmount();
    h.state.video = q({ isLoading: true });
    render(<VideoHealthCard />);
    expect(screen.getByTestId('media-health-loading')).toBeInTheDocument();
  });
});

describe('ImageCoverageTrendCard', () => {
  it('loading, erro com retry e vazio', () => {
    h.state.trend = q({ isLoading: true });
    const a = render(<ImageCoverageTrendCard />);
    expect(screen.getByTestId('coverage-trend-loading')).toBeInTheDocument();
    a.unmount();

    const refetch = vi.fn();
    h.state.trend = q({ isError: true, error: new Error('rls'), refetch });
    const b = render(<ImageCoverageTrendCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
    b.unmount();

    h.state.trend = q({ data: [] });
    render(<ImageCoverageTrendCard />);
    expect(screen.getByText('Ainda sem histórico.')).toBeInTheDocument();
  });

  it('com dados mostra o último valor e a variação contra 7 dias', () => {
    const data = Array.from({ length: 10 }, (_, i) => ({
      day: `2026-12-${String(i + 1).padStart(2, '0')}`,
      critico: 100 - i * 5,
      semNormalizacao: 10,
    }));
    h.state.trend = q({ data });
    render(<ImageCoverageTrendCard />);
    expect(screen.getByText('55')).toBeInTheDocument();
    expect(screen.getByText(/-35 vs\. 7 dias atrás/)).toBeInTheDocument();
  });
});

describe('PipelineKnownIssuesCard', () => {
  const issues = [
    {
      id: '1',
      bug_id: 'STOCK-SPOT-005',
      severity: 'high',
      status: 'open',
      layer: 'gold',
      table_affected: 'products',
      column_affected: 'stock',
      title: 'Estoque Gold diferente da soma das variantes',
      description: 'desc',
      root_cause: 'causa X',
      fix_instructions: 'faça Y',
      detected_at: '2026-12-01T00:00:00Z',
      fixed_at: null,
      supplier_name: 'Spot',
    },
    {
      id: '2',
      bug_id: 'OLD-001',
      severity: 'low',
      status: 'fixed',
      layer: 'bronze',
      table_affected: null,
      column_affected: null,
      title: 'Bug antigo',
      description: 'd',
      root_cause: null,
      fix_instructions: null,
      detected_at: '2026-11-01T00:00:00Z',
      fixed_at: '2026-11-02T00:00:00Z',
      supplier_name: null,
    },
  ];

  it('por padrão mostra só abertos e expande causa raiz e instruções', () => {
    h.state.issues = q({ data: issues });
    render(<PipelineKnownIssuesCard />);
    expect(screen.getByText(/STOCK-SPOT-005/)).toBeInTheDocument();
    expect(screen.queryByText(/OLD-001/)).not.toBeInTheDocument();
    expect(screen.getByText('1 alta(s) aberta(s)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /STOCK-SPOT-005/ }));
    expect(screen.getByText('causa X')).toBeInTheDocument();
    expect(screen.getByText('faça Y')).toBeInTheDocument();
  });

  it('loading, erro com retry, lista vazia', () => {
    h.state.issues = q({ isLoading: true });
    const a = render(<PipelineKnownIssuesCard />);
    expect(screen.getByTestId('known-issues-loading')).toBeInTheDocument();
    a.unmount();

    const refetch = vi.fn();
    h.state.issues = q({ isError: true, error: new Error('forbidden: requer papel dev'), refetch });
    const b = render(<PipelineKnownIssuesCard />);
    expect(screen.getByRole('alert')).toHaveTextContent('forbidden');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
    b.unmount();

    h.state.issues = q({ data: [] });
    render(<PipelineKnownIssuesCard />);
    expect(screen.getByText('Nenhum problema registrado.')).toBeInTheDocument();
  });
});

describe('PipelineHealthHistoryCard', () => {
  it('lista os checks CRITICAL/WARNING da última execução', () => {
    h.state.history = q({
      data: [
        {
          checked_at: '2026-12-09T01:00:00Z',
          critical_count: 1,
          warning_count: 1,
          ok_count: 6,
          results: [
            { check: 'orphan_variants', status: 'CRITICAL', value: 6, target: 0 },
            { check: 'swatch_duplicates', status: 'WARNING', value: 1, target: 0 },
            { check: 'orphan_images', status: 'OK', value: 0, target: 0 },
          ],
        },
      ],
    });
    render(<PipelineHealthHistoryCard />);
    expect(screen.getByText('1 crítico(s) agora')).toBeInTheDocument();
    expect(screen.getByText('orphan_variants')).toBeInTheDocument();
    expect(screen.getByText('swatch_duplicates')).toBeInTheDocument();
    expect(screen.queryByText('orphan_images')).not.toBeInTheDocument();
  });

  it('loading, erro com retry e vazio', () => {
    h.state.history = q({ isLoading: true });
    const a = render(<PipelineHealthHistoryCard />);
    expect(screen.getByTestId('health-history-loading')).toBeInTheDocument();
    a.unmount();

    const refetch = vi.fn();
    h.state.history = q({ isError: true, error: new Error('x'), refetch });
    const b = render(<PipelineHealthHistoryCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
    b.unmount();

    h.state.history = q({ data: [] });
    render(<PipelineHealthHistoryCard />);
    expect(screen.getByText('Nenhuma verificação registrada ainda.')).toBeInTheDocument();
  });
});

describe('CiVitalityCard', () => {
  it('loading mostra skeleton', () => {
    h.state.vitality = q({ isLoading: true });
    render(<CiVitalityCard />);
    expect(screen.getByTestId('ci-vitality-loading')).toBeInTheDocument();
  });

  it('erro mostra a mensagem da RPC e Tentar de novo refaz a consulta', () => {
    const refetch = vi.fn();
    h.state.vitality = q({ isError: true, error: new Error('rpc falhou'), refetch });
    render(<CiVitalityCard />);
    expect(screen.getByRole('alert')).toHaveTextContent('rpc falhou');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('sem snapshot avisa que o cron pode nao estar agendado', () => {
    h.state.vitality = q({ data: { snapshots: [], alerts: [] } });
    render(<CiVitalityCard />);
    expect(screen.getByText(/ainda n\u00e3o registrou nenhuma verifica\u00e7\u00e3o/)).toBeInTheDocument();
  });

  it('fila travada: selo, alerta aberto, workflows sem sucesso e metricas', () => {
    h.state.vitality = q({
      data: {
        snapshots: [
          {
            id: 's1',
            checked_at: '2026-12-13T12:00:00Z',
            verdict: 'fila_travada',
            reason: '3 run(s) em fila ha mais de 2h',
            runs_total: 30,
            runs_em_fila: 3,
            runs_fila_antiga: 3,
            runs_startup_failure: 0,
            horas_sem_sucesso: 0.5,
            workflows_sem_sucesso: [{ workflow: 'P0 Suites', horas_sem_sucesso: 7.5 }],
          },
        ],
        alerts: [
          {
            id: 'a1',
            verdict: 'fila_travada',
            reason: '3 run(s) em fila ha mais de 2h',
            aberto_em: '2026-12-13T12:00:00Z',
            resolvido_em: null,
          },
        ],
      },
    });
    render(<CiVitalityCard />);
    expect(screen.getAllByText('Fila travada').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Alertas abertos')).toBeInTheDocument();
    expect(screen.getByText('P0 Suites')).toBeInTheDocument();
    expect(screen.getByText('7.5 h')).toBeInTheDocument();
    expect(screen.getByText('menos de 1 h')).toBeInTheDocument();
    expect(screen.getAllByText(/em fila ha mais de 2h/).length).toBeGreaterThanOrEqual(2);
  });

  it('CI saudavel nao mostra alertas nem workflows travados', () => {
    h.state.vitality = q({
      data: {
        snapshots: [
          {
            id: 's1',
            checked_at: '2026-12-13T12:00:00Z',
            verdict: 'ok',
            reason: 'ultima conclusao success ha 0.2h',
            runs_total: 30,
            runs_em_fila: 1,
            runs_fila_antiga: 0,
            runs_startup_failure: 0,
            horas_sem_sucesso: 0.2,
            workflows_sem_sucesso: [],
          },
        ],
        alerts: [],
      },
    });
    render(<CiVitalityCard />);
    expect(screen.getAllByText('CI saud\u00e1vel').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Alertas abertos')).not.toBeInTheDocument();
    expect(screen.queryByText(/Workflows sem sucesso/)).not.toBeInTheDocument();
  });
});
