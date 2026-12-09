import { describe, expect, it } from 'vitest';
import {
  CONN_STALE_MINUTES,
  connectionUsageStatus,
  isConnectionDataStale,
  parseConnectionHealth,
} from '../connection-health';

describe('connectionUsageStatus', () => {
  it.each([
    [0, 'ok'],
    [49.9, 'ok'],
    [50, 'warn'],
    [74.9, 'warn'],
    [75, 'critical'],
    [100, 'critical'],
  ])('uso %s%% -> %s (mesmos cortes de v_connection_health)', (pct, status) => {
    expect(connectionUsageStatus(pct)).toBe(status);
  });

  it('sem número vira unknown', () => {
    expect(connectionUsageStatus(null)).toBe('unknown');
    expect(connectionUsageStatus(undefined)).toBe('unknown');
    expect(connectionUsageStatus(Number.NaN)).toBe('unknown');
  });
});

describe('isConnectionDataStale', () => {
  const now = new Date('2026-12-09T12:00:00Z').getTime();

  it('sem captura é stale', () => {
    expect(isConnectionDataStale(null, now)).toBe(true);
    expect(isConnectionDataStale('lixo', now)).toBe(true);
  });

  it(`captura com mais de ${CONN_STALE_MINUTES} min é stale; dentro do prazo não`, () => {
    expect(isConnectionDataStale('2026-12-09T11:50:00Z', now)).toBe(false);
    expect(isConnectionDataStale('2026-12-09T11:44:00Z', now)).toBe(true);
    expect(isConnectionDataStale('2026-10-13T17:10:09Z', now)).toBe(true);
  });
});

describe('parseConnectionHealth', () => {
  it('ordena do mais antigo ao mais novo e converte números', () => {
    const parsed = parseConnectionHealth({
      window_minutes: 180,
      latest_captured_at: '2026-12-09T11:55:00Z',
      snapshots: [
        {
          captured_at: '2026-12-09T11:55:00Z',
          total_conns: 40,
          usage_pct: '33.3',
          alert_sent: false,
        },
        { captured_at: '2026-12-09T11:50:00Z', total_conns: '30', usage_pct: 25 },
      ],
    });
    expect(parsed.snapshots.map((s) => s.captured_at)).toEqual([
      '2026-12-09T11:50:00Z',
      '2026-12-09T11:55:00Z',
    ]);
    expect(parsed.snapshots[0].total_conns).toBe(30);
    expect(parsed.snapshots[1].usage_pct).toBe(33.3);
    expect(parsed.latest_captured_at).toBe('2026-12-09T11:55:00Z');
  });

  it('payload vazio ou inválido não quebra', () => {
    expect(parseConnectionHealth(null)).toEqual({
      window_minutes: 180,
      latest_captured_at: null,
      snapshots: [],
    });
    expect(parseConnectionHealth({ snapshots: [{ total_conns: 1 }, 'x'] }).snapshots).toEqual([]);
  });
});
