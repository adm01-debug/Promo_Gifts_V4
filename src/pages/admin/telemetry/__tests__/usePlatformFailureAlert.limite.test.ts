import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { loadAlertConfig, usePlatformFailureAlert } from '../usePlatformFailureAlert';

vi.mock('../usePlatformFailureMetrics', () => ({
  usePlatformFailureMetrics: () => ({ data: undefined }),
}));

describe('limite do alerta de falhas', () => {
  it('fica entre 0 e 100%', () => {
    const { result } = renderHook(() => usePlatformFailureAlert());

    act(() =>
      result.current.setConfig({
        ...result.current.config,
        threshold503Pct: 250,
        thresholdColdStartPct: -3,
      }),
    );

    expect(loadAlertConfig()).toMatchObject({ threshold503Pct: 100, thresholdColdStartPct: 0 });
  });
});
