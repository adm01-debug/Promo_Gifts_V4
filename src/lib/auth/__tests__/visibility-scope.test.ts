/**
 * Escopo de vendas por papel: quem não é supervisor nem acima só enxerga o próprio.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { isOnlySelf, useSalesScope } from '../visibility-scope';

const { auth } = vi.hoisted(() => ({ auth: { value: {} as Record<string, unknown> } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth.value }));

describe('useSalesScope', () => {
  it.each([
    ['vendedor', false, false, 'self'],
    ['agente', false, false, 'self'],
    ['coordenador', false, false, 'self'],
    [null, false, false, 'self'],
    ['supervisor', false, true, 'team'],
    ['admin', false, true, 'all'],
    ['manager', false, true, 'all'],
    ['dev', true, true, 'all'],
  ])('papel %s → %s/%s → %s', (role, isDev, isSupervisorOrAbove, scope) => {
    auth.value = { role, isDev, isSupervisorOrAbove };
    const { result } = renderHook(() => useSalesScope());
    expect(result.current).toBe(scope);
    expect(isOnlySelf(result.current)).toBe(scope === 'self');
  });
});
