/**
 * A tela de login (anon) só envia o pedido via RPC; buscar a lista ali gera 42501
 * (anon não tem SELECT em password_reset_requests).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const fromMock = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      fromMock(table);
      return {
        select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
      };
    },
  },
}));
vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { usePasswordResetRequests } from '../usePasswordResetRequests';

describe('usePasswordResetRequests — autoFetch', () => {
  beforeEach(() => fromMock.mockReset());

  it('autoFetch=false não consulta password_reset_requests', async () => {
    const { result } = renderHook(() => usePasswordResetRequests({ autoFetch: false }));
    expect(result.current.isLoading).toBe(false);
    await new Promise((r) => {
      setTimeout(r, 0);
    });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('padrão continua buscando a lista (painel admin)', async () => {
    const { result } = renderHook(() => usePasswordResetRequests());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(fromMock).toHaveBeenCalledWith('password_reset_requests');
  });
});
