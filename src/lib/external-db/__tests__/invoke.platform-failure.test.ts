import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeEdge = vi.fn();
const reportPlatformFailure = vi.fn();

vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: (...a: unknown[]) => invokeEdge(...a) }));
vi.mock('@/lib/telemetry/platformFailureReporter', () => ({
  reportPlatformFailure: (...a: unknown[]) => reportPlatformFailure(...a),
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/cloud-status', () => ({
  ensureCloudReady: vi.fn(),
  getCachedCloudStatus: () => null,
  CloudNotReadyError: Error,
}));
vi.mock('../kill-switch-client', () => ({
  getKillSwitchState: () => Promise.resolve({ enabled: true, source: 'test', message: null }),
  invalidateKillSwitchCache: vi.fn(),
  KillSwitchActiveError: Error,
}));
vi.mock('../kill-switch-telemetry', () => ({ recordKillSwitchHit: vi.fn() }));
vi.mock('@/lib/telemetry/bridgeCallMetrics', () => ({
  recordBridgeCall: vi.fn(),
  estimatePayloadBytes: () => 0,
}));

import { invokeWithRetry } from '../invoke';

const err503 = () =>
  Object.assign(new Error('Service is temporarily unavailable'), { status: 503 });

describe('invokeWithRetry -> falhas de plataforma', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    invokeEdge.mockReset();
    reportPlatformFailure.mockReset();
  });

  it('reporta 503/cold start quando esgota os retries', async () => {
    invokeEdge.mockResolvedValue({ data: null, error: err503() });
    const promise = invokeWithRetry({ operation: 'select', table: 'products' }, 2);
    await vi.advanceTimersByTimeAsync(20_000);
    const result = await promise;

    expect(result.error).toBeTruthy();
    expect(invokeEdge).toHaveBeenCalledTimes(3);
    expect(reportPlatformFailure).toHaveBeenCalledTimes(1);
    expect(reportPlatformFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'select',
        table: 'products',
        is503: true,
        isColdStart: true,
        retryCount: 2,
      }),
    );
  });

  it('reporta também quando o cold start se recupera numa nova tentativa', async () => {
    invokeEdge
      .mockResolvedValueOnce({ data: null, error: err503() })
      .mockResolvedValueOnce({ data: { ok: true }, error: null });
    const promise = invokeWithRetry({ rpc: 'fn_x' }, 2);
    await vi.advanceTimersByTimeAsync(5_000);
    const result = await promise;

    expect(result.error).toBeNull();
    expect(reportPlatformFailure).toHaveBeenCalledTimes(1);
    expect(reportPlatformFailure).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'rpc:fn_x', rpcName: 'fn_x', retryCount: 1 }),
    );
  });

  it('não reporta sucesso limpo nem erro determinístico (sem 503/cold start)', async () => {
    invokeEdge.mockResolvedValueOnce({ data: { ok: true }, error: null });
    await invokeWithRetry({ operation: 'select', table: 'products' }, 2);

    invokeEdge.mockResolvedValueOnce({
      data: null,
      error: Object.assign(new Error('permission denied for table products'), { status: 403 }),
    });
    await invokeWithRetry({ operation: 'select', table: 'products' }, 2);

    expect(reportPlatformFailure).not.toHaveBeenCalled();
  });
});
