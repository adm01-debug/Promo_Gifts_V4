import { describe, expect, it } from 'vitest';
import { spotHealthLevel, spotScoreSeries, type SpotHealthRow } from '../spot-health';

const row = (checkAt: string, score: number | null): SpotHealthRow => ({
  check_at: checkAt,
  health_score_pct: score,
  notes: null,
  missing_cf_id: 0,
  downloading_stuck: 0,
  error_videos: 0,
  active_products: 10,
  products_with_main: 10,
});

describe('spotHealthLevel', () => {
  it.each([
    [100, 'good'],
    [95, 'good'],
    [94, 'warn'],
    [80, 'warn'],
    [79, 'bad'],
    [0, 'bad'],
  ])('nota %s -> %s', (score, level) => {
    expect(spotHealthLevel(score)).toBe(level);
  });

  it('sem nota vira unknown', () => {
    expect(spotHealthLevel(null)).toBe('unknown');
    expect(spotHealthLevel(undefined)).toBe('unknown');
  });
});

describe('spotScoreSeries', () => {
  it('inverte a lista (mais recente primeiro) para ordem cronológica e descarta linhas sem nota', () => {
    const rows = [row('2026-12-08', 90), row('2026-12-07', null), row('2026-12-06', 100)];
    expect(spotScoreSeries(rows)).toEqual([100, 90]);
  });
});
