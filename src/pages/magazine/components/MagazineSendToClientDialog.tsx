/**
 * "Enviar para cliente" — gera o link da revista só daquele contato (o vendedor passa
 * a ver quem abriu, quantas vezes e de onde) e abre o WhatsApp já com a mensagem.
 */
import { useState } from 'react';
import { Check, Copy, Link2, Loader2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ShareContactSelector,
  type ShareContactSelection,
} from '@/components/products/share/ShareContactSelector';
import { openWhatsAppShare } from '@/components/products/share/whatsapp';
import { buildRecipientUrl, createRecipientLink } from '@/services/magazineRecipientService';
import type { Magazine } from '@/types/magazine';

const FRIENDLY_ERRORS: Record<string, string> = {
  magazine_not_published: 'Publique a revista antes de enviar para o cliente.',
  forbidden: 'Você não tem acesso a esta revista.',
  magazine_not_found: 'Revista não encontrada.',
  contact_name_required: 'O contato escolhido está sem nome no cadastro.',
};

export function recipientErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  const known = Object.keys(FRIENDLY_ERRORS).find((key) => raw.includes(key));
  return known ? FRIENDLY_ERRORS[known] : 'Não foi possível gerar o link. Tente de novo.';
}

export function buildWhatsAppMessage(params: {
  contactName: string;
  companyName: string;
  magazineTitle: string;
  url: string;
}): string {
  const firstName = params.contactName.trim().split(/\s+/)[0] || params.contactName;
  return (
    `Olá, ${firstName}! Preparei a revista "${params.magazineTitle}" com produtos ` +
    `para a ${params.companyName}: ${params.url}`
  );
}

interface Props {
  magazine: Magazine | null;
  onOpenChange: (open: boolean) => void;
}

export function MagazineSendToClientDialog({ magazine, onOpenChange }: Props) {
  const [selection, setSelection] = useState<ShareContactSelection | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setSelection(null);
    setUrl(null);
    setBusy(false);
    setCopied(false);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) reset();
    onOpenChange(open);
  };

  const contactReady = Boolean(selection?.contactId && selection.contactName);

  const generate = async () => {
    if (!magazine || !selection?.contactId || !selection.contactName) return;
    setBusy(true);
    try {
      const link = await createRecipientLink(magazine.id, {
        companyId: selection.companyId,
        companyName: selection.companyName,
        contactId: selection.contactId,
        contactName: selection.contactName,
        contactPhone: selection.contactPhone ?? null,
        contactEmail: selection.contactEmail ?? null,
      });
      setUrl(buildRecipientUrl(link));
      if (link.reused) toast.info('Este contato já tinha um link desta revista — é o mesmo.');
    } catch (error) {
      toast.error(recipientErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const sendWhatsApp = () => {
    if (!magazine || !selection?.contactName || !url) return;
    const { opened } = openWhatsAppShare({
      phone: selection.contactPhone,
      message: buildWhatsAppMessage({
        contactName: selection.contactName,
        companyName: selection.companyName,
        magazineTitle: magazine.title,
        url,
      }),
    });
    if (!opened) toast.error('O navegador bloqueou a abertura do WhatsApp. Copie o link.');
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Link copiado.');
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  };

  return (
    <Dialog open={magazine !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="magazine-send-to-client">
        <DialogHeader>
          <DialogTitle>Enviar para cliente</DialogTitle>
          <DialogDescription>
            Cada contato recebe um link só dele. Você vai ver quando abriu, quantas vezes, até que
            página leu e de onde.
          </DialogDescription>
        </DialogHeader>

        {!url ? (
          <div className="space-y-3">
            <ShareContactSelector selection={selection} onSelect={setSelection} />
            {selection && !contactReady && (
              <p className="text-sm text-muted-foreground">
                Escolha um contato da empresa — o link é pessoal, para saber quem abriu.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm">
              Link de <strong>{selection?.contactName}</strong> ({selection?.companyName}):
            </p>
            <Input
              readOnly
              value={url}
              aria-label="Link do cliente"
              data-testid="recipient-link-url"
            />
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {!url ? (
            <Button
              onClick={generate}
              disabled={!contactReady || busy}
              data-testid="recipient-link-generate"
            >
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-2 h-4 w-4" />
              )}
              Gerar link
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={copy}>
                {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                Copiar link
              </Button>
              <Button onClick={sendWhatsApp}>
                <MessageCircle className="mr-2 h-4 w-4" /> Enviar no WhatsApp
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
