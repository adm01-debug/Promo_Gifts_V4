/**
 * O gate so pode sumir quando o PROPRIO usuario tem a versao vigente. Defeito que o teste impede:
 * depois de aceitar, a tela continuava presa, porque outra linha (do login ou de outro usuario,
 * que a supervisao enxerga) decidia o bloqueio e o novo insert dava 409.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Linha = {
  user_id: string;
  kind: string;
  version: string;
  granted: boolean;
  accepted_at: string;
};

const banco = vi.hoisted(() => ({ linhas: [] as Linha[] }));

// Banco de mentira com as regras que importam: ordem por accepted_at desc e indice unico.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => {
        const filtros: Array<(l: Linha) => boolean> = [];
        const consulta = {
          eq: (c: keyof Linha, v: unknown) => (filtros.push((l) => l[c] === v), consulta),
          in: (c: keyof Linha, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), consulta),
          order: () =>
            Promise.resolve({
              data: banco.linhas
                .filter((l) => filtros.every((f) => f(l)))
                .sort((a, b) => b.accepted_at.localeCompare(a.accepted_at)),
              error: null,
            }),
        };
        return consulta;
      },
      insert: (n: Linha) => {
        const repetida = banco.linhas.some(
          (l) => l.user_id === n.user_id && l.kind === n.kind && l.version === n.version,
        );
        if (repetida) return Promise.resolve({ error: { code: '23505', message: 'duplicada' } });
        banco.linhas.push({ ...n, accepted_at: '2026-12-15T12:00:00Z' });
        return Promise.resolve({ error: null });
      },
    }),
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'eu' } }) }));

import { useConsentGate } from '@/hooks/legal/useConsentGate';
import { CONSENT_VERSIONS } from '@/lib/legal/consent';

const linha = (user_id: string, kind: string, version: string, accepted_at: string): Linha => ({
  user_id,
  kind,
  version,
  granted: true,
  accepted_at,
});

function montar() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useConsentGate(), { wrapper });
}

describe('useConsentGate', () => {
  beforeEach(() => {
    banco.linhas = [];
  });

  it('libera quem ja aceitou, mesmo enxergando o aceite antigo de outra pessoa', async () => {
    banco.linhas = [
      linha('eu', 'terms', CONSENT_VERSIONS.terms, '2026-12-14T17:14:06Z'),
      linha('eu', 'privacy', CONSENT_VERSIONS.privacy, '2026-12-14T17:14:07Z'),
      linha('outra', 'terms', '2026-12-14', '2026-12-13T23:31:08Z'),
    ];
    const { result } = montar();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.missing).toEqual([]);
  });

  it('depois de aceitar, libera quem teve outra versao gravada pelo login', async () => {
    banco.linhas = [linha('eu', 'terms', '2026-12-14', '2026-12-13T23:31:08Z')];
    const { result } = montar();
    await waitFor(() => expect(result.current.mustAccept).toBe(true));
    await act(() => result.current.accept());
    await waitFor(() => expect(result.current.mustAccept).toBe(false));
  });

  it('o aceite de outra pessoa nao vale por mim', async () => {
    banco.linhas = [
      linha('outra', 'terms', CONSENT_VERSIONS.terms, '2026-12-14T00:00:00Z'),
      linha('outra', 'privacy', CONSENT_VERSIONS.privacy, '2026-12-14T00:00:00Z'),
    ];
    const { result } = montar();
    await waitFor(() => expect(result.current.missing).toEqual(['terms', 'privacy']));
  });
});
