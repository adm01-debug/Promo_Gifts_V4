import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlarmClock,
  Copy,
  Edit2,
  History,
  MoreHorizontal,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { EnviarOrcamentoDialog } from '@/components/envio-cliente/EnviarOrcamentoDialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { QuoteCancelDialog, QuoteCancelMenuItem } from '@/components/quotes/QuoteCancelDialog';
import { QuoteHistoryPanel } from '@/components/quotes/QuoteHistoryPanel';
import { NewFollowUpDialog } from '@/components/quotes/NewFollowUpDialog';
import { showUndoToast } from '@/utils/undoToast';
import { updateQuoteStatusSafely } from '@/lib/quotes/status-transition';
import type { useQuoteViewData } from '@/pages/quotes/quote-view/useQuoteViewData';

type DadosDaView = ReturnType<typeof useQuoteViewData>;

const ENVIAVEIS = ['pending', 'sent', 'viewed'];

interface QuoteViewActionsMenuProps {
  quote: NonNullable<DadosDaView['quote']>;
  quoteId: string | undefined;
  setQuote: DadosDaView['setQuote'];
  logQuoteHistory: DadosDaView['logQuoteHistory'];
  duplicateQuote: DadosDaView['duplicateQuote'];
  deleteQuote: DadosDaView['deleteQuote'];
  onDeleteRequest: () => void;
}

/**
 * Menu "Mais opções" do orçamento em leitura: enviar ao cliente, cancelar
 * sincronização, editar, duplicar, excluir e histórico. Extraído de QuoteViewPage sem mudança de
 * comportamento (o arquivo da página passava do limite de tamanho).
 */
export function QuoteViewActionsMenu({
  quote,
  quoteId,
  setQuote,
  logQuoteHistory,
  duplicateQuote,
  deleteQuote,
  onDeleteRequest,
}: QuoteViewActionsMenuProps) {
  const navigate = useNavigate();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [lembreteAberto, setLembreteAberto] = useState(false);
  const [envioAberto, setEnvioAberto] = useState(false);
  // montado no primeiro clique e mantido, para não perder o que foi preenchido
  const [envioMontado, setEnvioMontado] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7 rounded-full border-primary/40 hover:border-primary hover:bg-primary/10"
            aria-label="Mais opções"
          >
            <MoreHorizontal className="h-4 w-4 text-primary" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className="w-44 rounded-lg p-1.5 text-[12px] leading-tight tracking-tight [&_[role=menuitem]]:flex [&_[role=menuitem]]:items-center [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:rounded-md [&_[role=menuitem]]:px-2.5 [&_[role=menuitem]]:py-2 [&_svg]:h-3.5 [&_svg]:w-3.5"
        >
          {quoteId && ENVIAVEIS.includes(quote.status) && (
            <DropdownMenuItem
              onClick={() => {
                setEnvioMontado(true);
                setEnvioAberto(true);
              }}
              data-testid="quote-actions-enviar-cliente"
            >
              <Send className="mr-2 h-4 w-4" /> Enviar ao cliente
            </DropdownMenuItem>
          )}
          {quote.status === 'sent' && (
            <DropdownMenuItem
              onClick={async () => {
                try {
                  // BUG-REVERT-SILENT-FAIL FIX: Supabase .update() does NOT throw on RLS
                  // denial or DB errors — it returns { error }. Without destructuring, an
                  // RLS rejection was silently swallowed and the success toast fired anyway,
                  // misleading the seller into thinking the status was reverted when it wasn't.
                  // Etapa 099 (ACH-086): a escrita passa pelo caminho único, que valida
                  // sent → pending no mapa do FE antes do UPDATE.
                  await updateQuoteStatusSafely({
                    quoteId: quote.id ?? '',
                    from: quote.status,
                    to: 'pending',
                    source: 'ui',
                  });
                  await logQuoteHistory(
                    quote.id ?? '',
                    'status_change',
                    'Status revertido para Pendente',
                    { oldValue: quote.status, newValue: 'pending' },
                  );
                  setQuote((prev) => (prev ? { ...prev, status: 'pending' } : prev));
                  toast.success('Sincronização cancelada');
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Erro';
                  toast.error('Erro ao cancelar', { description: msg });
                }
              }}
              className="text-destructive focus:text-destructive"
            >
              <Undo2 className="mr-2 h-4 w-4" /> Cancelar Sincronização
            </DropdownMenuItem>
          )}
          {quoteId && (
            <DropdownMenuItem onClick={() => setLembreteAberto(true)}>
              <AlarmClock className="mr-2 h-4 w-4" /> Novo lembrete
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => navigate(`/orcamentos/${quoteId}/editar`)}>
            <Edit2 className="mr-2 h-4 w-4" /> Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              const newQuote = await duplicateQuote(quote.id ?? '');
              if (!newQuote?.id) {
                toast.error('Não foi possível duplicar o orçamento.');
                return;
              }
              const newId = newQuote.id;
              // Paridade com a exclusão: toast único com Desfazer (undo =
              // deletar a cópia recém-criada). 8s de janela.
              showUndoToast({
                title: 'Orçamento duplicado',
                description: 'Você pode desfazer esta ação.',
                duration: 8000,
                onUndo: async () => {
                  const ok = await deleteQuote(newId);
                  if (ok) toast.success('Duplicação desfeita.');
                  else toast.error('Não foi possível desfazer a duplicação.');
                },
              });
              navigate(`/orcamentos/${newId}`);
            }}
            data-testid="quote-actions-duplicate"
          >
            <Copy className="mr-2 h-4 w-4" /> Duplicar
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              if (!quote?.id) return;
              onDeleteRequest();
            }}
            className="text-destructive focus:text-destructive"
            data-testid="quote-actions-delete"
          >
            <Trash2 className="mr-2 h-4 w-4" /> Excluir
          </DropdownMenuItem>
          <QuoteCancelMenuItem status={quote.status} onRequest={() => setCancelOpen(true)} />
          <Sheet>
            <SheetTrigger asChild>
              <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                <History className="mr-2 h-4 w-4" /> Histórico
              </DropdownMenuItem>
            </SheetTrigger>
            <SheetContent className="flex flex-col gap-0 sm:max-w-md">
              <SheetHeader className="border-b border-border/40 pb-4">
                <SheetTitle className="flex items-center gap-2 text-base font-semibold">
                  <History className="h-4 w-4 text-primary" aria-hidden="true" />
                  Histórico de Alterações
                </SheetTitle>
              </SheetHeader>
              <div className="flex-1 overflow-hidden pt-4">
                <QuoteHistoryPanel quoteId={quote.id ?? ''} />
              </div>
            </SheetContent>
          </Sheet>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* `onCancelled` fecha o unico buraco do fluxo: a RPC `soft_delete_quote` grava
          'cancelled' no banco, mas sem este callback a tela do orcamento continuava
          exibindo o status antigo (selo, botoes de acao) ate um recarregamento. */}
      <QuoteCancelDialog
        quoteId={quoteId}
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        onCancelled={() => setQuote((prev) => (prev ? { ...prev, status: 'cancelled' } : prev))}
      />
      {lembreteAberto && quoteId && (
        <NewFollowUpDialog
          open
          onOpenChange={setLembreteAberto}
          quoteId={quoteId}
          quoteNumber={quote.quote_number ?? undefined}
        />
      )}
      {envioMontado && quoteId && (
        <EnviarOrcamentoDialog
          key={quoteId}
          open={envioAberto}
          onOpenChange={setEnvioAberto}
          quoteId={quoteId}
          numero={quote.quote_number ?? ''}
          empresaId={quote.client_id}
          contatoId={quote.contact_id}
          onEnviado={() =>
            setQuote((prev) =>
              prev && prev.status === 'pending' ? { ...prev, status: 'sent' } : prev,
            )
          }
        />
      )}
    </>
  );
}
