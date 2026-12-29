/**
 * QuoteApprovalLinkButton — emite (ou reaproveita) o link público de aprovação
 * do orçamento e entrega ao vendedor para enviar ao cliente.
 *
 * O token vive em `quote_approval_tokens` (RLS `qatokens_insert_scope`: o próprio
 * vendedor pode inserir). O portal que o cliente abre é `/aprovacao/:token`.
 */
import { useState } from 'react';
import { Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { isChampionsOwnedQuoteStatus } from '@/lib/quotes/champions-ownership';
import { QuoteChampionsOwnershipNotice } from './QuoteChampionsOwnershipNotice';

interface QuoteApprovalLinkButtonProps {
  quoteId: string;
  quoteNumber?: string | null;
  clientName?: string | null;
  /** Orçamentos já fechados não recebem link novo. */
  status?: string | null;
  className?: string;
}

const CLOSED_STATUSES = ['approved', 'converted', 'cancelled', 'rejected'];

export function QuoteApprovalLinkButton({
  quoteId,
  quoteNumber,
  clientName,
  status,
  className,
}: QuoteApprovalLinkButtonProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState('');

  if (status && CLOSED_STATUSES.includes(status)) return null;
  // Decisão do dono (13/12/2026): aprovação por clique desligada — vale só por
  // e-mail corporativo (RN-24), registrada no Promo Champions.
  if (isChampionsOwnedQuoteStatus('approved')) return <QuoteChampionsOwnershipNotice />;

  async function generateLink() {
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const sellerId = userData.user?.id;
      if (!sellerId) {
        toast.error('Sessão expirada. Entre novamente para gerar o link.');
        return;
      }

      const { data: existing, error: existingError } = await supabase
        .from('quote_approval_tokens')
        .select('token')
        .eq('quote_id', quoteId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existingError) throw existingError;

      let token = existing?.token ?? '';
      if (!token) {
        const { data: created, error: insertError } = await supabase
          .from('quote_approval_tokens')
          .insert({ quote_id: quoteId, seller_id: sellerId, client_name: clientName ?? null })
          .select('token')
          .single();
        if (insertError) throw insertError;
        token = created.token;
      }

      const url = `${window.location.origin}/aprovacao/${token}`;
      setLink(url);
      setOpen(true);
      try {
        await navigator.clipboard.writeText(url);
        toast.success('Link copiado. Envie ao cliente.');
      } catch {
        toast.success('Link gerado.');
      }
    } catch (err) {
      logger.error('[QuoteApprovalLinkButton] falha ao gerar link', err);
      toast.error('Não foi possível gerar o link.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={generateLink}
        disabled={loading}
        className={className}
        data-testid="quote-approval-link"
      >
        {loading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Link2 className="mr-2 h-4 w-4" />
        )}
        Link de aprovação
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Link de aprovação do cliente</DialogTitle>
            <DialogDescription>
              Orçamento {quoteNumber ?? quoteId} — o cliente abre sem login, confere os itens e
              assina a aprovação eletronicamente.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <Button
              variant="outline"
              onClick={() => window.open(link, '_blank', 'noopener')}
              className="shrink-0"
            >
              Abrir
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
