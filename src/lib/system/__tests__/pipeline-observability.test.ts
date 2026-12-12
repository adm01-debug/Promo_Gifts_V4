import { describe, expect, it } from 'vitest';
import {
  ALL,
  countOpenBySeverity,
  failingChecksOfLatest,
  filterKnownIssues,
  normalizeHealthRuns,
  timelineLastHours,
  type PipelineKnownIssue,
} from '../pipeline-observability';

const issue = (over: Partial<PipelineKnownIssue>): PipelineKnownIssue => ({
  id: 'i',
  bug_id: 'B-1',
  severity: 'high',
  status: 'open',
  layer: 'silver',
  table_affected: null,
  column_affected: null,
  title: 't',
  description: 'd',
  root_cause: null,
  fix_instructions: null,
  detected_at: '2026-12-01T00:00:00Z',
  fixed_at: null,
  supplier_name: null,
  ...over,
});

describe('filterKnownIssues / countOpenBySeverity', () => {
  const issues = [
    issue({ id: '1', severity: 'high', status: 'open' }),
    issue({ id: '2', severity: 'low', status: 'open' }),
    issue({ id: '3', severity: 'high', status: 'fixed' }),
  ];

  it('filtra por status e severidade combinados', () => {
    expect(filterKnownIssues(issues, ALL, ALL)).toHaveLength(3);
    expect(filterKnownIssues(issues, 'open', ALL).map((i) => i.id)).toEqual(['1', '2']);
    expect(filterKnownIssues(issues, 'open', 'high').map((i) => i.id)).toEqual(['1']);
    expect(filterKnownIssues(issues, 'fixed', 'low')).toEqual([]);
  });

  it('conta só abertos por severidade', () => {
    expect(countOpenBySeverity(issues)).toEqual({ high: 1, low: 1 });
  });
});

describe('normalizeHealthRuns', () => {
  it('ignora lixo e garante results como lista', () => {
    expect(normalizeHealthRuns(null)).toEqual([]);
    expect(normalizeHealthRuns([null, { critical_count: 1 }])).toEqual([]);
    const [run] = normalizeHealthRuns([
      {
        checked_at: '2026-12-09T01:00:00Z',
        critical_count: '2',
        warning_count: 1,
        ok_count: 5,
        results: null,
      },
    ]);
    expect(run).toEqual({
      checked_at: '2026-12-09T01:00:00Z',
      critical_count: 2,
      warning_count: 1,
      ok_count: 5,
      results: [],
    });
  });
});

describe('timelineLastHours / failingChecksOfLatest', () => {
  const run = (checkedAt: string, results: { check: string; status: string }[] = []) => ({
    checked_at: checkedAt,
    critical_count: 0,
    warning_count: 0,
    ok_count: 0,
    results,
  });

  it('mantém só as últimas 48 h (inclusive) contadas da execução mais recente, em ordem cronológica', () => {
    const runs = [
      run('2026-12-09T01:00:00Z'),
      run('2026-12-06T01:00:00Z'),
      run('2026-12-08T05:00:00Z'),
      run('2026-12-07T01:00:00Z'),
    ];
    expect(timelineLastHours(runs, 48).map((r) => r.checked_at)).toEqual([
      '2026-12-07T01:00:00Z',
      '2026-12-08T05:00:00Z',
      '2026-12-09T01:00:00Z',
    ]);
    expect(timelineLastHours([], 48)).toEqual([]);
  });

  it('lista CRITICAL antes de WARNING só da última execução', () => {
    const runs = [
      run('2026-12-09T01:00:00Z', [
        { check: 'swatch_duplicates', status: 'WARNING' },
        { check: 'orphan_images', status: 'OK' },
        { check: 'gap_sem_cf_images', status: 'CRITICAL' },
      ]),
      run('2026-12-08T01:00:00Z', [{ check: 'velho', status: 'CRITICAL' }]),
    ];
    expect(failingChecksOfLatest(runs).map((c) => c.check)).toEqual([
      'gap_sem_cf_images',
      'swatch_duplicates',
    ]);
    expect(failingChecksOfLatest([])).toEqual([]);
  });
});
