/**
 * Ações de revista no menu da lista: "Enviar PDF ao cliente" (dono ou supervisor) e, na
 * publicada, "Ver pública", "Enviar para cliente" e "Quem abriu" — mais os diálogos, num
 * hook para a MagazineListPage não crescer.
 * O aviso de abertura leva a `/magazine?quem-abriu=<id>`, que abre "Quem abriu" sozinho.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink, Eye, FileUp, Send } from 'lucide-react';
import { EnviarAoClienteDialog } from '@/components/envio-cliente/EnviarAoClienteDialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import type { Magazine } from '@/types/magazine';
import { MagazineSendToClientDialog } from './MagazineSendToClientDialog';
import { MagazineRecipientsDialog, type RecipientsTarget } from './MagazineRecipientsDialog';

const WHO_PARAM = 'quem-abriu';

export function useMagazineRecipientDialogs(magazines: Magazine[]) {
  const [sendTarget, setSendTarget] = useState<Magazine | null>(null);
  const [whoTarget, setWhoTarget] = useState<RecipientsTarget | null>(null);
  const [pdfTarget, setPdfTarget] = useState<Magazine | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const { user, isSupervisorOrAbove } = useAuth();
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
      {pdfTarget && (
        <EnviarAoClienteDialog
          key={pdfTarget.id}
          open={pdfOpen}
          onOpenChange={setPdfOpen}
          tipo="revista"
          materialId={pdfTarget.id}
          titulo={pdfTarget.title}
          empresaInicial={pdfTarget.branding.clientCrmId}
          linkImpressao={`/magazine/${pdfTarget.id}/print`}
        />
      )}
    </>
  );

  return {
    menu: {
      onSend: setSendTarget,
      onWho: (m: Magazine) => setWhoTarget({ id: m.id, title: m.title }),
      onSendPdf: (m: Magazine) => {
        setPdfTarget(m);
        setPdfOpen(true);
      },
      podeEnviarPdf: (m: Magazine) =>
        m.status !== 'archived' && (isSupervisorOrAbove || m.ownerId === user?.id),
    },
    dialogs,
  };
}

interface MenuItemsProps {
  magazine: Magazine;
  onSend: (m: Magazine) => void;
  onWho: (m: Magazine) => void;
  onSendPdf: (m: Magazine) => void;
  podeEnviarPdf: (m: Magazine) => boolean;
}

/** Itens do menu "…" de uma revista (substitui o antigo "Ver pública"). */
export function MagazinePublishedMenuItems({
  magazine,
  onSend,
  onWho,
  onSendPdf,
  podeEnviarPdf,
}: MenuItemsProps) {
  const enviarPdf = podeEnviarPdf(magazine) && (
    <DropdownMenuItem
      onClick={() => onSendPdf(magazine)}
      data-testid={`magazine-send-pdf-${magazine.id}`}
    >
      <FileUp className="mr-2 h-3.5 w-3.5" /> Enviar PDF ao cliente
    </DropdownMenuItem>
  );
  if (magazine.status !== 'published' || !magazine.publicToken) return <>{enviarPdf}</>;
  return (
    <>
      {enviarPdf}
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
