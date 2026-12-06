/**
 * QuoteApprovalLinkDialog — gera e copia o link publico de aprovacao do orcamento.
 * O cliente abre /aprovacao/:token, ve valor e validade e aprova ou recusa sem login.
 */
import { useEffect, useState } from 'react';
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
import { Loader2, Copy, Check, Link2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface QuoteApprovalLinkDialogProps {
  quoteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ApprovalLink {
  token: string;
  expires_at: string | null;
}

export function QuoteApprovalLinkDialog({ quoteId, open, onOpenChange }: QuoteApprovalLinkDialogProps) {
  const [link, setLink] = useState<ApprovalLink | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !quoteId) return;
    let cancelado = false;
    setLoading(true);
    setError(null);
    setCopied(false);
    setLink(null);

    void (async () => {
      const { data, error: rpcError } = await supabase.rpc('create_quote_approval_link', {
        _quote_id: quoteId,
      });
      if (cancelado) return;
      if (rpcError) {
        setError(
          rpcError.message.includes('not_allowed')
            ? 'Só o vendedor responsável ou a gestão pode gerar este link.'
            : 'Não foi possível gerar o link de aprovação. Tente novamente.',
        );
        setLoading(false);
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      setLink({ token: row.token, expires_at: row.expires_at ?? null });
      setLoading(false);
    })();

    return () => {
      cancelado = true;
    };
  }, [open, quoteId]);

  const url = link ? `${window.location.origin}/aprovacao/${link.token}` : '';

  const handleCopy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Link copiado. Envie ao cliente por e-mail ou WhatsApp.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" /> Link de aprovação para o cliente
          </DialogTitle>
          <DialogDescription>
            O cliente vê o valor, a validade e aprova ou recusa sem criar conta. Você é avisado assim
            que ele responder.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Gerando link...
          </div>
        )}

        {!loading && error && <p className="py-6 text-sm text-destructive">{error}</p>}

        {!loading && link && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input value={url} readOnly onFocus={(e) => e.currentTarget.select()} />
              <Button variant="outline" size="icon" onClick={handleCopy} aria-label="Copiar link">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            {link.expires_at && (
              <p className="text-xs text-muted-foreground">
                Link válido até {new Date(link.expires_at).toLocaleDateString('pt-BR')}.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            disabled={!url}
          >
            <ExternalLink className="mr-2 h-4 w-4" /> Abrir prévia
          </Button>
          <Button onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}