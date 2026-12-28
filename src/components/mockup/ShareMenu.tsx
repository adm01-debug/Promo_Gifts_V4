/**
 * ShareMenu — Multi-format sharing dropdown
 */

import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { Share2, Download, Link2, Mail, MessageCircle, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { saveMockupPdf } from '@/lib/mockup-pdf';
import { resolveMockupAssetUrl } from '@/lib/mockup-storage';

interface ShareMenuProps {
  mockupUrl: string;
  productName?: string;
  techniqueName?: string;
  /** Optional ref to the mockup image element for PDF capture */
  imageRef?: React.RefObject<HTMLImageElement>;
  className?: string;
}

export function ShareMenu({ mockupUrl, productName, techniqueName, className }: ShareMenuProps) {
  const fileName = `mockup-${productName?.replace(/\s+/g, '-') || 'produto'}`;

  // L131: `mockup-assets` é privado — a URL recebida pode estar vencida (histórico
  // aberto há dias). Link compartilhado fora do app precisa ser reemitido agora,
  // com a validade cheia, ou quem receber abre uma página de erro.
  const freshShareUrl = async (): Promise<string> =>
    (await resolveMockupAssetUrl(mockupUrl)) ?? mockupUrl;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(await freshShareUrl());
      toast.success('Link copiado!');
    } catch (err: unknown) {
      logger.error('[ShareMenu] Falha ao copiar link:', err);
      toast.error('Erro ao copiar link');
    }
  };

  const handleDownloadPNG = async () => {
    try {
      const response = await fetch(await freshShareUrl());
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('PNG baixado!');
    } catch (err: unknown) {
      logger.error('[ShareMenu] Falha ao baixar PNG:', err);
      toast.error('Erro ao baixar PNG');
    }
  };

  const handleDownloadPDF = async () => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = await freshShareUrl();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      await saveMockupPdf(
        { data: img, format: 'PNG', width: img.width, height: img.height },
        {
          fileName,
          heading: {
            title: productName || 'Mockup',
            subtitle: techniqueName ? `Técnica: ${techniqueName}` : undefined,
          },
        },
      );
      toast.success('PDF gerado!');
    } catch (err: unknown) {
      logger.error('[ShareMenu] Falha ao gerar PDF:', err);
      toast.error('Erro ao gerar PDF');
    }
  };

  const handleWhatsApp = async () => {
    const text = `Confira o mockup${productName ? `: ${productName}` : ''}${techniqueName ? ` (${techniqueName})` : ''}\n${await freshShareUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleEmail = async () => {
    const subject = encodeURIComponent(`Mockup${productName ? `: ${productName}` : ''}`);
    const link = await freshShareUrl();
    const body = encodeURIComponent(
      `Olá,\n\nSegue o mockup do produto${productName ? ` ${productName}` : ''}${techniqueName ? ` com técnica ${techniqueName}` : ''}:\n\n${link}\n\nAtenciosamente`,
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Compartilhar mockup" className={className}>
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Compartilhar</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleCopyLink} className="cursor-pointer">
          <Link2 className="mr-2 h-4 w-4" aria-hidden="true" /> Copiar link
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleWhatsApp} className="cursor-pointer">
          <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" /> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleEmail} className="cursor-pointer">
          <Mail className="mr-2 h-4 w-4" aria-hidden="true" /> Email
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Baixar</DropdownMenuLabel>
        <DropdownMenuItem onClick={handleDownloadPNG} className="cursor-pointer">
          <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Download PNG
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleDownloadPDF} className="cursor-pointer">
          <FileText className="mr-2 h-4 w-4" aria-hidden="true" /> Download PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
