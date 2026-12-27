import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const untypedRpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc }));
vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { usePublicCollection } from '../usePublicCollection';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('usePublicCollection', () => {
  it('lê pela RPC pública, nunca pelas tabelas (anon não tem GRANT nelas)', async () => {
    const collection = {
      id: 'col-1',
      name: 'Kit Natal',
      description: 'Sugestões',
      color: '#FF0000',
      icon: '🎁',
      shareExpiresAt: null,
      items: [{ id: 'it-1', productId: 'p-1', productName: 'Caneta Azul', priceAtSave: 12.5 }],
    };
    untypedRpc.mockResolvedValue({ data: collection, error: null });
    const { result } = renderHook(() => usePublicCollection('token-valido'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(untypedRpc).toHaveBeenCalledWith('get_colecao_publica', { p_token: 'token-valido' });
    expect(result.current.data).toEqual(collection);
  });

  it('devolve null quando o token não existe ou expirou (link inválido)', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => usePublicCollection('inexistente'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('falha do banco vira erro, não link inválido', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });
    const { result } = renderHook(() => usePublicCollection('token-valido'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
  });

  it('não consulta o banco sem token', () => {
    renderHook(() => usePublicCollection(undefined), { wrapper });
    expect(untypedRpc).not.toHaveBeenCalled();
  });
});
