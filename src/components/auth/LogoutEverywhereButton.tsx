import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LogoutEverywhereDialog } from './LogoutEverywhereDialog';

export function LogoutEverywhereButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <LogOut className="mr-2 h-4 w-4" />
        Sair de todos os aparelhos
      </Button>
      <LogoutEverywhereDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
