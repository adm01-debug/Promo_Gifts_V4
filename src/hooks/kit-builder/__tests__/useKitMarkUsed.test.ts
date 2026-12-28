import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKitMarkUsed } from '../useKitMarkUsed';

const bumpLastUsed = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/kit-builder/useCustomKitPersistence', () => ({
  useCustomKitPersistence: () => ({ bumpLastUsed }),
}));

describe('useKitMarkUsed', () => {
  beforeEach(() => {
    bumpLastUsed.mockReset();
  });

  it('marca o uso uma vez por kit aberto', () => {
    const { rerender } = renderHook(({ scope }) => useKitMarkUsed(scope), {
      initialProps: { scope: null as string | null },
    });
    expect(bumpLastUsed).not.toHaveBeenCalled();

    rerender({ scope: 'u1:kit-a' });
    rerender({ scope: 'u1:kit-a' });
    rerender({ scope: 'u1:kit-b' });

    expect(bumpLastUsed.mock.calls).toEqual([['kit-a'], ['kit-b']]);
  });
});
