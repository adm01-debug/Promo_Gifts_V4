import { describe, it, expect, vi, beforeEach } from 'vitest';
import { notificationPreferenceService } from '../notificationPreferenceService';

const { getUser, eq, upsert } = vi.hoisted(() => ({
  getUser: vi.fn(),
  eq: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser },
    from: () => ({ select: () => ({ eq }), upsert }),
  },
}));

describe('notificationPreferenceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  });

  it('lê só as preferências da própria pessoa', async () => {
    eq.mockResolvedValue({ data: [{ category: 'system' }], error: null });

    await expect(notificationPreferenceService.getPreferences()).resolves.toEqual([
      { category: 'system' },
    ]);
    expect(eq).toHaveBeenCalledWith('user_id', 'u1');
  });

  it('sem sessão não consulta nem grava', async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    await expect(notificationPreferenceService.getPreferences()).resolves.toEqual([]);
    await expect(
      notificationPreferenceService.updatePreference('system', { push_enabled: false }),
    ).resolves.toBe(false);
    expect(eq).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('grava por pessoa e categoria, e devolve false quando o banco recusa', async () => {
    upsert.mockResolvedValueOnce({ error: null });
    upsert.mockResolvedValueOnce({ error: { message: 'negado' } });

    await expect(
      notificationPreferenceService.updatePreference('system', { push_enabled: false }),
    ).resolves.toBe(true);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'u1', category: 'system', push_enabled: false }),
      { onConflict: 'user_id, category' },
    );
    await expect(
      notificationPreferenceService.updatePreference('system', { push_enabled: true }),
    ).resolves.toBe(false);
  });
});
