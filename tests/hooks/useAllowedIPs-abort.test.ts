/**
 * BUG-22 Regression Test — useAllowedIPs AbortController
 *
 * Verifica que a consulta do IP (get-visitor-info) é abortada quando o componente desmonta
 * e que setState não é chamado após unmount.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '../components/render-helpers';
import { waitFor } from '@testing-library/react';
import { renderHookWithProviders } from './_helpers/render-hook-providers';
import { mockFromOnce, resetSupabaseMocks } from './_helpers/mock-supabase-builder';
import { useAllowedIPs } from '@/hooks/admin/useAllowedIPs';

// Garante que useAuth esteja disponível com retorno estável em TODOS os testes
// (vi.restoreAllMocks no afterEach apagaria o mockReturnValue do render-helpers).
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn().mockReturnValue({
    user: { id: 'test-user-id', email: 'test@test.com' },
    session: { access_token: 'mock-token' },
    loading: false,
    signOut: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
}));

const invokeEdge = vi.hoisted(() => vi.fn());
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge }));

describe('useAllowedIPs — BUG-22: AbortController em fetchCurrentIP', () => {
  beforeEach(() => {
    resetSupabaseMocks();
    invokeEdge.mockReset().mockResolvedValue({ data: { ip: '203.0.113.1' }, error: null });
    mockFromOnce({ data: [], error: null });
  });

  it('aborta a consulta do IP ao desmontar', async () => {
    let signal: AbortSignal | undefined;
    invokeEdge.mockImplementation((_fn: string, options: { signal?: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => {}); // nunca resolve
    });

    const { unmount } = renderHookWithProviders(() => useAllowedIPs());
    await waitFor(() => expect(invokeEdge).toHaveBeenCalled());
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('silencia AbortError', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    invokeEdge.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));

    const { result } = renderHookWithProviders(() => useAllowedIPs());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const abortErrors = consoleSpy.mock.calls.filter(
      ([msg]) => typeof msg === 'string' && msg.toLowerCase().includes('abort'),
    );
    expect(abortErrors).toHaveLength(0);
    consoleSpy.mockRestore();
  });

  it('define currentIP com o endereço que o servidor enxerga', async () => {
    const { result } = renderHookWithProviders(() => useAllowedIPs());
    await waitFor(() => expect(result.current.currentIP).toBe('203.0.113.1'));
  });

  it('falha da consulta não derruba a tela', async () => {
    invokeEdge.mockResolvedValue({ data: null, error: { message: 'fora do ar' } });
    const { result } = renderHookWithProviders(() => useAllowedIPs());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.currentIP).toBeNull();
  });
});
