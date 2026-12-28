import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { maybeSingle, eq } = vi.hoisted(() => ({ maybeSingle: vi.fn(), eq: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (...args: unknown[]) => {
          eq(...args);
          return { maybeSingle };
        },
      }),
    }),
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'coordenacao', email: 'coordenacao@exemplo.test' },
    profile: { full_name: 'Coordenação' },
  }),
}));

import { useQuoteSeller } from '../useQuoteSeller';

describe('useQuoteSeller', () => {
  beforeEach(() => {
    maybeSingle.mockReset();
    eq.mockReset();
  });

  it('assina com o dono do orçamento, não com quem abriu a tela', async () => {
    maybeSingle.mockResolvedValue({
      data: { full_name: 'Dona do Orçamento', email: 'dona@exemplo.test' },
      error: null,
    });
    const { result } = renderHook(() => useQuoteSeller('dona'));
    expect(result.current.name).toBe('Vendedor');
    await waitFor(() => expect(result.current.name).toBe('Dona do Orçamento'));
    expect(result.current.email).toBe('dona@exemplo.test');
    expect(eq).toHaveBeenCalledWith('user_id', 'dona');
  });

  it('no próprio orçamento usa o perfil já carregado, sem consulta', () => {
    const { result } = renderHook(() => useQuoteSeller('coordenacao'));
    expect(result.current).toEqual({ name: 'Coordenação', email: 'coordenacao@exemplo.test' });
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  it('sem permissão para ler o perfil, fica o rótulo neutro', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useQuoteSeller('dona'));
    await waitFor(() => expect(maybeSingle).toHaveBeenCalled());
    expect(result.current).toEqual({ name: 'Vendedor', email: undefined });
  });
});
