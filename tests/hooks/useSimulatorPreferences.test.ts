/**
 * Guarda de hidratação: cloudPreferences só deve sobrescrever o state uma vez
 * por sessão. Achado #67 de
 * docs/auditoria-planejado-nao-implementado-2026-11-28/dominios/ui-design-a11y-mobile.md
 * — sem a guarda, um refetch do useQuery (ex: window refocus) reaplicava o
 * valor antigo da nuvem por cima de edições locais já feitas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const m = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  queryData: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: m.user }) }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: m.queryData }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false, error: null }),
}));

import { useSimulatorPreferences } from '@/hooks/simulation/useSimulatorPreferences';

beforeEach(() => {
  vi.clearAllMocks();
  m.user = { id: 'u1' };
  m.queryData = null;
  localStorage.clear();
});
afterEach(cleanup);

describe('useSimulatorPreferences', () => {
  it('hydrates from cloud once, then local edits survive a later cloud refetch', () => {
    m.queryData = { preferredView: 'cards', lastQuantity: 100 };
    const { result, rerender } = renderHook(() => useSimulatorPreferences());

    expect(result.current.preferences.preferredView).toBe('cards');

    // User edits locally during this session.
    act(() => result.current.setPreferredView('table'));
    expect(result.current.preferences.preferredView).toBe('table');

    // A background refetch (e.g. window refocus) resolves with a NEW object
    // reference carrying the stale cloud value from before the edit.
    m.queryData = { preferredView: 'cards', lastQuantity: 100 };
    rerender();

    expect(result.current.preferences.preferredView).toBe('table');
  });
});
