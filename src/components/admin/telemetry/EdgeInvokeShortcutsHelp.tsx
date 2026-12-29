import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ACTIONS = [
  'Trocar a janela: 1 min, 5 min, 15 min ou 1 h (fica lembrada).',
  'Exportar os eventos da sessão em CSV ou JSON.',
  'Copiar o request id de uma falha.',
  'Buscar o request id nos registros.',
  'Limpar os eventos da sessão.',
];

/** A tecla "?" nesta tela mostra o que o painel faz (no lugar do tour geral). */
export function EdgeInvokeShortcutsHelp() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key !== '?' || typing || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(true);
    };
    // Captura: chega antes do atalho global, que também escuta "?".
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ações do painel de chamadas</DialogTitle>
          <DialogDescription>Abra esta lista a qualquer momento com a tecla ?.</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {ACTIONS.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
