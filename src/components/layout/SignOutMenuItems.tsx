import { useState } from 'react';
import { LogOut, MonitorOff } from 'lucide-react';
import { LogoutEverywhereDialog } from '@/components/auth/LogoutEverywhereDialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

/** Saídas do menu do usuário: só deste aparelho, ou de todos com confirmação. */
export function SignOutMenuItems({ onSignOut }: { onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenuItem
        className="cursor-pointer hover:bg-primary/10 focus:bg-primary/10"
        data-testid="user-menu-item-sair-de-todos"
        onSelect={(event) => {
          // O menu fica montado por baixo da confirmação, que vive dentro dele.
          event.preventDefault();
          setOpen(true);
        }}
      >
        <MonitorOff className="mr-2 h-4 w-4" />
        Sair de todos os aparelhos
      </DropdownMenuItem>
      <DropdownMenuItem
        className="cursor-pointer text-destructive hover:bg-destructive/10 focus:bg-destructive/10 focus:text-destructive"
        onClick={onSignOut}
      >
        <LogOut className="mr-2 h-4 w-4" />
        Sair
      </DropdownMenuItem>
      <LogoutEverywhereDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
