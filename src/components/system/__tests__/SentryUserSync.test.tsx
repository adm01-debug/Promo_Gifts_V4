import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SentryUserSync } from '../SentryUserSync';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
const setSentryUser = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/sentry', () => ({ setSentryUser }));

describe('SentryUserSync', () => {
  beforeEach(() => {
    auth.user = null;
    setSentryUser.mockClear();
  });

  it('não chama nada para visitante', () => {
    render(<SentryUserSync />);
    expect(setSentryUser).not.toHaveBeenCalled();
  });

  it('informa o id ao entrar e limpa ao sair', () => {
    const view = render(<SentryUserSync />);
    auth.user = { id: 'u-1' };
    view.rerender(<SentryUserSync />);
    expect(setSentryUser).toHaveBeenLastCalledWith({ id: 'u-1' });
    auth.user = null;
    view.rerender(<SentryUserSync />);
    expect(setSentryUser).toHaveBeenLastCalledWith(null);
  });
});
