import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DoNotDisturbCard } from '../DoNotDisturbCard';

const merge = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({
  user: { id: 'u-1' },
  profile: {
    preferences: { dnd_enabled: true, dnd_start: '01:00', dnd_end: '10:00' },
  },
  refreshProfile: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/profile-preferences', () => ({ mergeProfilePreferences: merge }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('DoNotDisturbCard', () => {
  beforeEach(() => {
    merge.mockReset().mockResolvedValue(undefined);
  });

  it('mostra em Brasília o que está guardado em UTC e grava de volta em UTC', async () => {
    render(<DoNotDisturbCard />);
    expect(screen.getByLabelText('Das')).toHaveValue('22:00');
    expect(screen.getByLabelText('Até')).toHaveValue('07:00');

    await userEvent.click(screen.getByRole('button', { name: 'Salvar horário' }));

    await waitFor(() =>
      expect(merge).toHaveBeenCalledWith('u-1', {
        dnd_enabled: true,
        dnd_start: '01:00',
        dnd_end: '10:00',
      }),
    );
  });
});
