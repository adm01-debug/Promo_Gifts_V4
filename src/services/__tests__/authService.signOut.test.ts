/**
 * Tarefa #171 — sair encerra só o aparelho atual.
 * scope 'global' revogava a sessão em todos os aparelhos do usuário.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetStructuredLoggerMock } from '@/test/mockStructuredLogger';

vi.mock('@/lib/telemetry/structuredLogger', async () => {
  const mod = await import('@/test/mockStructuredLogger');
  return mod.structuredLoggerMockFactory();
});

vi.mock('@/lib/auth/safeAuthCall', () => ({
  __resetBreakers: vi.fn(),
  safeAuthCall: vi.fn(),
}));

const mockAuth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
}));
const mockRpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: mockAuth, rpc: mockRpc },
}));

import { authService } from '@/services/authService';

describe('authService.signOut', () => {
  beforeEach(() => {
    resetStructuredLoggerMock();
    vi.clearAllMocks();
    mockAuth.signOut.mockResolvedValue({ error: null });
    mockRpc.mockResolvedValue({ error: null });
  });

  it("usa scope 'local' para não derrubar os outros aparelhos", async () => {
    await authService.signOut();
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('registra o logout antes de encerrar a sessão', async () => {
    await authService.signOut();
    expect(mockRpc).toHaveBeenCalledWith('log_user_logout');
  });

  it('encerra a sessão mesmo se o RPC de log falhar', async () => {
    mockRpc.mockRejectedValue(new Error('rpc fora'));
    await authService.signOut();
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
