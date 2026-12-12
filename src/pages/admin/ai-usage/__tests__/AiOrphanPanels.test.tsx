import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AiDescriptionCoveragePanel } from '../AiDescriptionCoveragePanel';
import { AiRoutingDecisionsPanel } from '../AiRoutingDecisionsPanel';
import { parseAiGenerationStats } from '@/lib/ai/generation-stats';
import { parseRoutingDecision } from '@/lib/ai/routing-decisions';

const state = vi.hoisted(() => ({
  stats: { data: undefined as unknown, isLoading: false, error: null as unknown },
  routing: { data: undefined as unknown, isLoading: false, error: null as unknown },
  refetch: vi.fn(),
}));

vi.mock('@/hooks/intelligence/useAiGenerationStats', () => ({
  useAiGenerationStats: () => ({ ...state.stats, refetch: state.refetch, isFetching: false }),
}));
vi.mock('@/hooks/intelligence/useAiRoutingDecisions', () => ({
  AI_ROUTING_LIMIT: 200,
  useAiRoutingDecisions: () => ({ ...state.routing, refetch: state.refetch, isFetching: false }),
}));

beforeEach(() => {
  state.stats = { data: undefined, isLoading: false, error: null };
  state.routing = { data: undefined, isLoading: false, error: null };
  state.refetch.mockClear();
});

describe('AiDescriptionCoveragePanel', () => {
  it('mostra skeleton ao carregar', () => {
    state.stats.isLoading = true;
    render(<AiDescriptionCoveragePanel />);
    expect(screen.getByTestId('ai-coverage-loading')).toBeTruthy();
  });

  it('mostra erro com retry', () => {
    state.stats.error = new Error('boom');
    render(<AiDescriptionCoveragePanel />);
    expect(screen.getByText('boom')).toBeTruthy();
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(state.refetch).toHaveBeenCalled();
  });

  it('renderiza totais, categoria e história vazia', () => {
    state.stats.data = parseAiGenerationStats({
      total_products: 100,
      with_ai_description: 80,
      pending_generation: 20,
      percentage_complete: 80,
      by_category: [{ category: 'Mochilas', total: 10, with_ai: 8, pending: 2 }],
      versions_distribution: { '0': 20, '1': 80 },
      history_stats: null,
    });
    render(<AiDescriptionCoveragePanel />);
    expect(screen.getByText('80.0%')).toBeTruthy();
    expect(screen.getByText('Mochilas')).toBeTruthy();
    expect(screen.getByText(/Sem histórico de gerações/)).toBeTruthy();
  });
});

describe('AiRoutingDecisionsPanel', () => {
  const mk = (id: string, outcome: string) =>
    parseRoutingDecision({
      id,
      created_at: '2026-12-09T10:00:00Z',
      function_name: 'fn-a',
      outcome,
      total_attempts: 1,
      total_duration_ms: 100,
      final_model_id: null,
      attempted_models: ['m1'],
      attempted_outcomes: [{ status: 'error', model_id: 'm1', error_kind: 'auth', latency_ms: 5 }],
    });

  it('vazio', () => {
    state.routing.data = { decisions: [], modelNames: {} };
    render(<AiRoutingDecisionsPanel period="week" />);
    expect(screen.getByText('Nenhuma decisão no período')).toBeTruthy();
  });

  it('erro com retry', () => {
    state.routing.error = new Error('sem acesso');
    render(<AiRoutingDecisionsPanel period="week" />);
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(state.refetch).toHaveBeenCalled();
  });

  it('agrega outcome e expande as tentativas', () => {
    state.routing.data = {
      decisions: [mk('1', 'all_failed'), mk('2', 'success')],
      modelNames: { m1: 'DeepSeek Chat' },
    };
    render(<AiRoutingDecisionsPanel period="week" />);
    expect(screen.getByTestId('routing-pct-all_failed').textContent).toBe('50.0%');
    expect(screen.getByTestId('routing-pct-quota_blocked').textContent).toBe('0.0%');
    fireEvent.click(screen.getAllByLabelText('Ver tentativas')[0]);
    expect(screen.getByText(/1\. DeepSeek Chat/)).toBeTruthy();
    expect(screen.getByText('erro: auth')).toBeTruthy();
  });
});
