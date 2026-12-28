import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DeleteUserDialog } from '../DeleteUserDialog';
import type { UserWithRole } from '../types';

const user = { user_id: 'u1', full_name: 'Ana', email: 'ana@exemplo.com' } as UserWithRole;

const confirm = async (ok: boolean) => {
  const onClose = vi.fn();
  const onConfirm = vi.fn().mockResolvedValue(ok);
  render(<DeleteUserDialog user={user} onClose={onClose} onConfirm={onConfirm} />);
  fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('u1'));
  return onClose;
};

describe('DeleteUserDialog', () => {
  it('diz quem será excluído', () => {
    render(<DeleteUserDialog user={user} onClose={vi.fn()} onConfirm={vi.fn()} />);

    expect(screen.getByText(/"Ana"/)).toBeInTheDocument();
  });

  it('fecha quando a exclusão dá certo', async () => {
    const onClose = await confirm(true);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
