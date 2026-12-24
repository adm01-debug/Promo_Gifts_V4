import { describe, expect, it } from 'vitest';
import { parseAiGenerationStats } from '../generation-stats';
import {
  parseRoutingDecision,
  summarizeRoutingDecisions,
  type RoutingRow,
} from '../routing-decisions';

describe('parseAiGenerationStats', () => {
  it('converte o JSON da RPC em tipo estrito', () => {
    const s = parseAiGenerationStats({
      total_products: 8485,
      with_ai_description: 7256,
      pending_generation: 1229,
      percentage_complete: 85.52,
      by_category: [{ category: 'Mochilas', total: 351, with_ai: 332, pending: 19 }],
      versions_distribution: { '1': 6421, '0': 1229 },
      history_stats: {
        total_versions: 8234,
        total_tokens_used: 14823785,
        avg_generation_time_ms: 1000,
      },
      generated_at: '2026-12-09T08:23:35Z',
    });
    expect(s.percentageComplete).toBe(85.52);
    expect(s.byCategory[0]).toEqual({ category: 'Mochilas', total: 351, withAi: 332, pending: 19 });
    expect(s.versions.map((v) => v.version)).toEqual([0, 1]);
    expect(s.history?.totalTokens).toBe(14823785);
  });

  it('history_stats de tabela vazia (total_versions 0, SUM/AVG nulos) vira history null', () => {
    const s = parseAiGenerationStats({
      history_stats: { total_versions: 0, total_tokens_used: null, avg_generation_time_ms: null },
    });
    expect(s.history).toBeNull();
  });

  it('history_stats nulo vira history null; ausentes viram 0', () => {
    const s = parseAiGenerationStats({ history_stats: null });
    expect(s.history).toBeNull();
    expect(s.totalProducts).toBe(0);
    expect(s.byCategory).toEqual([]);
  });

  it('rejeita resposta que não é objeto', () => {
    expect(() => parseAiGenerationStats(null)).toThrow();
    expect(() => parseAiGenerationStats([])).toThrow();
  });
});

function row(over: Partial<RoutingRow>): RoutingRow {
  return {
    id: over.id ?? 'a',
    created_at: '2026-12-09T10:00:00Z',
    function_name: over.function_name ?? 'fn-a',
    outcome: over.outcome ?? 'success',
    total_attempts: 1,
    total_duration_ms: over.total_duration_ms ?? 100,
    final_model_id: null,
    attempted_models: over.attempted_models ?? null,
    attempted_outcomes: over.attempted_outcomes ?? [],
  };
}

describe('routing decisions', () => {
  it('parseia tentativas na ordem e cai para attempted_models quando falta model_id', () => {
    const d = parseRoutingDecision(
      row({
        attempted_models: ['m1', 'm2'],
        attempted_outcomes: [
          {
            status: 'error',
            model_id: 'm1',
            error_kind: 'auth',
            latency_ms: 543,
            provider_slug: 'deepseek',
          },
          { status: 'ok', latency_ms: 80 },
        ],
      }),
    );
    expect(d.attempts).toHaveLength(2);
    expect(d.attempts[0]).toMatchObject({ modelId: 'm1', errorKind: 'auth', latencyMs: 543 });
    expect(d.attempts[1]).toMatchObject({ modelId: 'm2', status: 'ok' });
  });

  it('attempted_outcomes inválido vira lista vazia', () => {
    expect(parseRoutingDecision(row({ attempted_outcomes: 'x' })).attempts).toEqual([]);
  });

  it('agrega % por outcome, duração média e taxa de fallback por função', () => {
    const ds = [
      row({ id: '1', outcome: 'success', total_duration_ms: 100 }),
      row({ id: '2', outcome: 'fallback_used', total_duration_ms: 300 }),
      row({ id: '3', outcome: 'all_failed', function_name: 'fn-b', total_duration_ms: 200 }),
      row({ id: '4', outcome: 'fallback_used', total_duration_ms: 400 }),
    ].map(parseRoutingDecision);
    const s = summarizeRoutingDecisions(ds);
    expect(s.total).toBe(4);
    expect(s.pct.fallback_used).toBe(50);
    expect(s.pct.all_failed).toBe(25);
    expect(s.avgDurationMs).toBe(250);
    const a = s.byFunction.find((f) => f.functionName === 'fn-a');
    expect(a).toMatchObject({ total: 3, fallbackUsed: 2 });
    expect(a?.fallbackRate).toBeCloseTo(66.67, 1);
  });

  it('lista vazia não divide por zero', () => {
    const s = summarizeRoutingDecisions([]);
    expect(s).toMatchObject({ total: 0, avgDurationMs: 0, byFunction: [] });
  });
});
