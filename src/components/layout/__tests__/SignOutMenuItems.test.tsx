import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SignOutMenuItems } from '../SignOutMenuItems';

const signOut = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ signOut }) }));

async function openMenu(onSignOut = vi.fn()) {
  const user = userEvent.setup();
  render(
    <DropdownMenu>
      <DropdownMenuTrigger>Conta</DropdownMenuTrigger>
      <DropdownMenuContent>
        <SignOutMenuItems onSignOut={onSignOut} />
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  await user.click(screen.getByRole('button', { name: 'Conta' }));
  return { user, onSignOut };
}

describe('SignOutMenuItems', () => {
  beforeEach(() => {
    signOut.mockReset().mockResolvedValue(undefined);
  });

  it('Sair encerra só este aparelho, sem perguntar', async () => {
    const { user, onSignOut } = await openMenu();
    await user.click(await screen.findByRole('menuitem', { name: 'Sair' }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('Sair de todos pede confirmação antes de derrubar as sessões', async () => {
    const { user } = await openMenu();
    await user.click(await screen.findByRole('menuitem', { name: 'Sair de todos os aparelhos' }));
    expect(signOut).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Sair de todos' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ allDevices: true }));
  });
});
