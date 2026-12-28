import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockInvoke } = vi.hoisted(() => ({ mockInvoke: vi.fn() }));

vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: mockInvoke,
  newIdempotencyKey: () => 'chave',
}));

import { useStepUpAuth } from '@/hooks/auth/useStepUpAuth';

describe('useStepUpAuth: recusa do código chega legível', () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it.each([
    ['otp_invalid', /Código incorreto/],
    ['challenge_expired', /expirou/],
    ['max_attempts', /Tentativas esgotadas/],
    ['rate_limit_exceeded', /Muitos pedidos/],
  ])('%s', async (codigo, texto) => {
    mockInvoke
      .mockResolvedValueOnce({ data: { challenge_id: 'c1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: codigo } });
    const { result } = renderHook(() => useStepUpAuth());

    await act(async () => {
      await result.current.requestChallenge({ action: 'promote_dev', actionLabel: 'Promover' });
    });
    await act(async () => {
      await result.current.verifyOtp('123456');
    });

    expect(result.current.state.error).toMatch(texto);
  });
});
