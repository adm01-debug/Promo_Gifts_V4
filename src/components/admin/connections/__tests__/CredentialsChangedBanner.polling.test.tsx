import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CredentialsChangedBanner } from '../CredentialsChangedBanner';

// L104: `integration_credentials` não entra na publicação do Realtime (payload leva
// secret_value). O banner detecta mudança por polling de secret_name/updated_at.
const rows = vi.hoisted(() => ({
  current: [
    { secret_name: 'STRIPE_SECRET', updated_at: '2026-12-05T10:00:00Z' },
    { secret_name: 'BITRIX_WEBHOOK', updated_at: '2026-12-05T10:00:00Z' },
  ] as Array<{ secret_name: string | null; updated_at: string | null }>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({ data: rows.current, error: null }),
    }),
  },
}));

vi.mock('@/hooks/admin', () => ({
  useSecretsManager: () => ({
    refreshCache: vi.fn(() => Promise.resolve({ ok: true })),
    list: vi.fn(() => Promise.resolve([])),
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

describe('CredentialsChangedBanner — detecção por polling (L104)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    rows.current = [
      { secret_name: 'STRIPE_SECRET', updated_at: '2026-12-05T10:00:00Z' },
      { secret_name: 'BITRIX_WEBHOOK', updated_at: '2026-12-05T10:00:00Z' },
    ];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não mostra aviso quando nada mudou', async () => {
    render(<CredentialsChangedBanner />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(screen.queryByText('Credenciais alteradas no banco')).toBeNull();
  });

  it('mostra o aviso e o nome do secret quando uma credencial é alterada', async () => {
    render(<CredentialsChangedBanner />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0); // primeira leitura semeia o retrato
    });
    rows.current = [
      { secret_name: 'STRIPE_SECRET', updated_at: '2026-12-05T12:00:00Z' },
      { secret_name: 'BITRIX_WEBHOOK', updated_at: '2026-12-05T10:00:00Z' },
    ];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText('Credenciais alteradas no banco')).toBeTruthy();
    expect(screen.getByText(/STRIPE_SECRET/)).toBeTruthy();
  });
});
