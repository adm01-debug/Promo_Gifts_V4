import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ signOut: vi.fn(), rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signOut: mocks.signOut }, rpc: mocks.rpc },
}));

import { authService } from '../authService';

describe('authService.signOut', () => {
  beforeEach(() => {
    mocks.signOut.mockReset().mockResolvedValue({ error: null });
    mocks.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  });

  it('encerra só este aparelho', async () => {
    await authService.signOut();
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('encerra em todos quando a pessoa pede', async () => {
    await authService.signOut({ allDevices: true });
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'global' });
  });

  it('sai mesmo com o registro de saída fora do ar', async () => {
    mocks.rpc.mockRejectedValue(new Error('fora'));
    await authService.signOut();
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
});
