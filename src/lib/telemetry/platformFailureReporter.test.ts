import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const isPaused = vi.fn(() => false);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('./instrumentationControl', () => ({ isInstrumentationPaused: () => isPaused() }));

import {
  MAX_PER_MINUTE,
  PER_OPERATION_INTERVAL_MS,
  reportPlatformFailure,
  resetPlatformFailureReporterForTests,
  type PlatformFailureReport,
} from './platformFailureReporter';

const base: PlatformFailureReport = {
  operation: 'rpc:fn_x',
  rpcName: 'fn_x',
  durationMs: 1234.6,
  errorMessage: 'Service is temporarily unavailable',
  is503: true,
  isColdStart: true,
  retryCount: 3,
};

describe('reportPlatformFailure', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    rpc.mockReset();
    rpc.mockResolvedValue({ data: 'id', error: null });
    isPaused.mockReturnValue(false);
    resetPlatformFailureReporterForTests();
  });

  it('chama record_platform_failure com os argumentos normalizados', () => {
    expect(reportPlatformFailure(base)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('record_platform_failure', {
      p_operation: 'rpc:fn_x',
      p_table: undefined,
      p_rpc_name: 'fn_x',
      p_duration_ms: 1235,
      p_error_message: 'Service is temporarily unavailable',
      p_is_503: true,
      p_is_cold_start: true,
      p_retry_count: 3,
    });
  });

  it('trunca a mensagem de erro em 300 caracteres', () => {
    reportPlatformFailure({ ...base, errorMessage: 'x'.repeat(500) });
    const args = rpc.mock.calls[0][1] as { p_error_message: string };
    expect(args.p_error_message).toHaveLength(300);
  });

  it('não chama a RPC quando o kill-switch da instrumentação está pausado', () => {
    isPaused.mockReturnValue(true);
    expect(reportPlatformFailure(base)).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('limita a 1 registro por operação a cada 30 s', () => {
    expect(reportPlatformFailure(base)).toBe(true);
    expect(reportPlatformFailure(base)).toBe(false);
    vi.advanceTimersByTime(PER_OPERATION_INTERVAL_MS + 1);
    expect(reportPlatformFailure(base)).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('limita a 20 registros por minuto por aba', () => {
    for (let i = 0; i < MAX_PER_MINUTE; i += 1) {
      expect(reportPlatformFailure({ ...base, operation: `op-${i}` })).toBe(true);
    }
    expect(reportPlatformFailure({ ...base, operation: 'op-extra' })).toBe(false);
    vi.advanceTimersByTime(60_001);
    expect(reportPlatformFailure({ ...base, operation: 'op-extra' })).toBe(true);
  });

  it('não propaga erro quando a RPC rejeita ou lança', async () => {
    rpc.mockRejectedValueOnce(new Error('rede caiu'));
    expect(() => reportPlatformFailure(base)).not.toThrow();
    await vi.advanceTimersByTimeAsync(0);

    rpc.mockImplementationOnce(() => {
      throw new Error('síncrono');
    });
    expect(() => reportPlatformFailure({ ...base, operation: 'outra' })).not.toThrow();
  });
});
