import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: mocks.invoke },
    from: vi.fn(),
    storage: { from: vi.fn() },
  },
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.success, warning: mocks.warning, error: mocks.error },
}));

import { useUserManagement } from '../useUserManagement';

const FORM = { full_name: 'Fulano', email: 'fulano@promo.com', is_active: false };

describe('useUserManagement — desativar usuário avisa quando a sessão não caiu', () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.success.mockReset();
    mocks.warning.mockReset();
    mocks.error.mockReset();
  });

  it('mostra aviso, e não sucesso, quando a edge devolve sessions_revoked=false', async () => {
    mocks.invoke.mockResolvedValue({ data: { success: true, sessions_revoked: false }, error: null });
    const { result } = renderHook(() => useUserManagement());

    await act(async () => {
      await result.current.handleSaveEdit('u-1', FORM);
    });

    expect(mocks.warning).toHaveBeenCalledTimes(1);
    expect(mocks.warning.mock.calls[0][0]).toContain('sessões abertas seguem válidas');
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it('mostra sucesso quando as sessões foram revogadas', async () => {
    mocks.invoke.mockResolvedValue({ data: { success: true, sessions_revoked: true }, error: null });
    const { result } = renderHook(() => useUserManagement());

    await act(async () => {
      await result.current.handleSaveEdit('u-1', FORM);
    });

    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it('não avisa nada ao reativar o usuário', async () => {
    mocks.invoke.mockResolvedValue({ data: { success: true, sessions_revoked: null }, error: null });
    const { result } = renderHook(() => useUserManagement());

    await act(async () => {
      await result.current.handleSaveEdit('u-1', { ...FORM, is_active: true });
    });

    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.warning).not.toHaveBeenCalled();
  });
});
