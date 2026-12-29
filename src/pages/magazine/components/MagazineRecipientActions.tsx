/**
 * Ações de revista publicada no menu da lista: "Ver pública", "Enviar para cliente" e
 * "Quem abriu" — mais os dois diálogos, num hook para a MagazineListPage não crescer.
 * O aviso de abertura leva a `/magazine?quem-abriu=<id>`, que abre "Quem abriu" sozinho.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, Eye, Send } from 'lucide-react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { Magazine } from '@/types/magazine';
import { MagazineSendToClientDialog } from './MagazineSendToClientDialog';
import { MagazineRecipientsDialog, type RecipientsTarget } from './MagazineRecipientsDialog';

const WHO_PARAM = 'quem-abriu';

export function useMagazineRecipientDialogs(magazines: Magazine[]) {
  const [sendTarget, setSendTarget] = useState<Magazine | null>(null);
  const [whoTarget, setWhoTarget] = useState<RecipientsTarget | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const whoParam = searchParams.get(WHO_PARAM);

  useEffect(() => {
    if (!whoParam) return;
    const found = magazines.find((m) => m.id === whoParam);
    if (found) setWhoTarget({ id: found.id, title: found.title });
    else if (magazines.length > 0) setWhoTarget({ id: whoParam, title: 'revista' });
  }, [whoParam, magazines]);

  const closeWho = (open: boolean) => {
    if (open) return;
    setWhoTarget(null);
    if (whoParam) {
      const next = new URLSearchParams(searchParams);
      next.delete(WHO_PARAM);
      setSearchParams(next, { replace: true });
    }
  };

  const dialogs = (
    <>
      <MagazineSendToClientDialog
        magazine={sendTarget}
        onOpenChange={(o) => !o && setSendTarget(null)}
      />
      <MagazineRecipientsDialog target={whoTarget} onOpenChange={closeWho} />
    </>
  );

  return {
    openSend: setSendTarget,
    openWho: (m: Magazine) => setWhoTarget({ id: m.id, title: m.title }),
    dialogs,
  };
}

interface MenuItemsProps {
  magazine: Magazine;
  onSend: (m: Magazine) => void;
  onWho: (m: Magazine) => void;
}

/** Itens do menu "…" de uma revista publicada (substitui o antigo "Ver pública"). */
export function MagazinePublishedMenuItems({ magazine, onSend, onWho }: MenuItemsProps) {
  if (magazine.status !== 'published' || !magazine.publicToken) return null;
  return (
    <>
      <DropdownMenuItem
        onClick={() => onSend(magazine)}
        data-testid={`magazine-send-${magazine.id}`}
      >
        <Send className="mr-2 h-3.5 w-3.5" /> Enviar para cliente
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onWho(magazine)} data-testid={`magazine-who-${magazine.id}`}>
        <Eye className="mr-2 h-3.5 w-3.5" /> Quem abriu
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a
          href={`/revista-publica/${magazine.publicToken}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink className="mr-2 h-3.5 w-3.5" /> Ver pública
        </a>
      </DropdownMenuItem>
    </>
  );
}
