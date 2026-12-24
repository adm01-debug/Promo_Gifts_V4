/**
 * Prova de execução: a validação de RLS roda no boot quando há sessão — e só então.
 * O validador existia pronto e nenhum arquivo o chamava.
 */
import { render, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession, validateRLSPolicies } = vi.hoisted(() => ({
  getSession: vi.fn(),
  validateRLSPolicies: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
      }),
    }),
  },
}));
vi.mock('@/lib/supabase/rls-validator', () => ({ validateRLSPolicies }));
vi.mock('@/lib/env/supabase-placeholder', () => ({
  isSupabaseLighthousePlaceholder: () => false,
}));

import { AppBootstrap } from '../AppBootstrap';

beforeEach(() => {
  getSession.mockReset();
  validateRLSPolicies.mockReset();
});
afterEach(cleanup);

describe('AppBootstrap', () => {
  it('valida as políticas de RLS quando existe sessão', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    render(
      <AppBootstrap>
        <span>conteúdo</span>
      </AppBootstrap>,
    );
    await waitFor(() => expect(validateRLSPolicies).toHaveBeenCalledTimes(1));
  });

  it('não valida nada sem sessão — anon não tem acesso às tabelas críticas', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    render(
      <AppBootstrap>
        <span>conteúdo</span>
      </AppBootstrap>,
    );
    await waitFor(() => expect(getSession).toHaveBeenCalled());
    expect(validateRLSPolicies).not.toHaveBeenCalled();
  });
});
