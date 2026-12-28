/**
 * Qual linha de `role_permissions` cada papel do app consulta, e o que o
 * `useRBAC` real libera a partir dela. Complementa tests/hooks/useRBAC.test.tsx.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRBAC } from '@/hooks/auth/useRBAC';

const { auth, queriedRoles } = vi.hoisted(() => ({
  auth: { value: {} as Record<string, unknown> },
  queriedRoles: [] as string[],
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_column: string, role: string) => {
          queriedRoles.push(role);
          return Promise.resolve({ data: [{ permission_code: `ler_${role}` }], error: null });
        },
      }),
    }),
  },
}));

async function rbacFor(role: string | null, overrides: Record<string, unknown> = {}) {
  auth.value = {
    user: { id: 'u1' },
    profile: { id: 'p1' },
    role,
    roles: role ? [role] : [],
    isLoading: false,
    isDev: false,
    isSupervisor: false,
    ...overrides,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => useRBAC(), {
    wrapper: ({ children }) => React.createElement(QueryClientProvider, { client }, children),
  });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current;
}

beforeEach(() => {
  queriedRoles.length = 0;
});

describe('useRBAC — papel consultado', () => {
  it.each([
    ['vendedor', 'agente', 'vendedor'],
    ['coordenador', 'agente', 'vendedor'],
    ['papel_inventado', 'agente', 'vendedor'],
    [null, 'agente', 'vendedor'],
    ['supervisor', 'supervisor', 'manager'],
    ['manager', 'supervisor', 'manager'],
    ['admin', 'supervisor', 'manager'],
  ])('%s vale como %s e lê as permissões de %s', async (role, normalized, dbRole) => {
    const rbac = await rbacFor(role);
    expect(rbac.role.name).toBe(normalized);
    expect(queriedRoles).toEqual([dbRole]);
    expect(rbac.hasPermissionByCode(`ler_${dbRole}`)).toBe(true);
    expect(rbac.hasPermissionByCode('manage_users')).toBe(false);
  });

  it('dev não consulta a tabela e pode tudo', async () => {
    const rbac = await rbacFor('dev', { isDev: true });
    expect(queriedRoles).toEqual([]);
    expect(rbac.hasPermission('delete', 'users')).toBe(true);
    expect(rbac.meetsRequiredRole('dev')).toBe(true);
  });

  it('a hierarquia exigida pela tela barra quem está abaixo', async () => {
    const agente = await rbacFor('vendedor');
    expect(agente.meetsRequiredRole('agente')).toBe(true);
    expect(agente.meetsRequiredRole('supervisor')).toBe(false);
    expect(agente.meetsRequiredRole('dev')).toBe(false);

    const supervisor = await rbacFor('supervisor');
    expect(supervisor.meetsRequiredRole('supervisor')).toBe(true);
    expect(supervisor.meetsRequiredRole('dev')).toBe(false);
  });
});
