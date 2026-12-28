/**
 * "Enviar PDF ao cliente" no menu da lista (dono ou supervisor), com o diálogo de
 * envio, num hook para a MagazineListPage não crescer.
 */
import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { EnviarAoClienteDialog } from '@/components/envio-cliente/EnviarAoClienteDialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import type { Magazine } from '@/types/magazine';

export function useMagazineRecipientDialogs() {
  const [pdfTarget, setPdfTarget] = useState<Magazine | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const { user, isSupervisorOrAbove } = useAuth();

  const dialogs = pdfTarget && (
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
  );

  return {
    menu: {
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
  onSendPdf: (m: Magazine) => void;
  podeEnviarPdf: (m: Magazine) => boolean;
}

export function MagazinePublishedMenuItems({
  magazine,
  onSendPdf,
  podeEnviarPdf,
}: MenuItemsProps) {
  if (!podeEnviarPdf(magazine)) return null;
  return (
    <DropdownMenuItem
      onClick={() => onSendPdf(magazine)}
      data-testid={`magazine-send-pdf-${magazine.id}`}
    >
      <FileUp className="mr-2 h-3.5 w-3.5" /> Enviar PDF ao cliente
    </DropdownMenuItem>
  );
}
