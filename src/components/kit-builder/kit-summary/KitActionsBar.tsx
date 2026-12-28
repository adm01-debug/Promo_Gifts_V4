import { Button } from '@/components/ui/button';
import { Loader2, Download, ShoppingCart, MessageCircle, Save } from 'lucide-react';
import { formatCurrency } from '@/lib/kit-builder';
import type { KitStockStatus } from '@/hooks/kit-builder/useKitStockValidation';

interface KitActionsBarProps {
  isValid: boolean;
  pricesKnown?: boolean;
  isAddingToQuote?: boolean;
  hasStockIssues?: boolean;
  stockStatus?: KitStockStatus;
  kitName: string;
  kitTag?: string | null;
  kitQuantity: number;
  unitPrice: number;
  total: number;
  items: Array<{ quantity: number; name: string }>;
  onAddToQuote?: () => void;
  onExportPDF?: () => void;
  onSaveDraft?: () => void;
  isSavingDraft?: boolean;
  /** O plano de volumes ainda está sendo calculado e entra no PDF. */
  isFreightLoading?: boolean;
}

/** Por que o PDF não sai agora, ou `null` quando pode sair. */
function pdfBlockReason(
  isValid: boolean,
  hasStockIssues: boolean,
  isFreightLoading: boolean,
): string | null {
  if (!isValid) return 'Resolva as pendências do kit antes de exportar o PDF.';
  if (hasStockIssues) return 'O PDF só sai com o estoque de todos os itens confirmado.';
  if (isFreightLoading) return 'Calculando os volumes: aguarde para exportar o PDF.';
  return null;
}

export function KitActionsBar({
  isValid,
  pricesKnown = true,
  isAddingToQuote,
  hasStockIssues = false,
  stockStatus = 'idle',
  kitName,
  kitTag,
  kitQuantity,
  unitPrice,
  total,
  items,
  onAddToQuote,
  onExportPDF,
  onSaveDraft,
  isSavingDraft,
  isFreightLoading = false,
}: KitActionsBarProps) {
  const pdfBlocked = pricesKnown ? pdfBlockReason(isValid, hasStockIssues, isFreightLoading) : null;
  return (
    <div className={`grid grid-cols-1 gap-3 ${onSaveDraft ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
      {onSaveDraft && (
        <Button variant="outline" onClick={onSaveDraft} disabled={isSavingDraft || !pricesKnown}>
          {isSavingDraft ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Salvar rascunho
        </Button>
      )}
      <Button
        variant="outline"
        onClick={onExportPDF}
        disabled={!pricesKnown || !!pdfBlocked}
        aria-describedby={pdfBlocked ? 'kit-pdf-note' : undefined}
      >
        <Download className="mr-2 h-4 w-4" />
        Exportar PDF
      </Button>
      <Button
        disabled={!pricesKnown || !isValid || hasStockIssues || isAddingToQuote}
        onClick={onAddToQuote}
      >
        {isAddingToQuote ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <ShoppingCart className="mr-2 h-4 w-4" />
        )}
        {isAddingToQuote
          ? 'Criando...'
          : stockStatus === 'checking'
            ? 'Verificando estoque'
            : stockStatus === 'unknown'
              ? 'Estoque não confirmado'
              : hasStockIssues
                ? 'Estoque insuficiente'
                : 'Criar Orçamento'}
      </Button>
      <Button
        variant="outline"
        className="border-primary/50 text-primary hover:bg-primary/10 dark:text-primary"
        disabled={!pricesKnown || !isValid}
        aria-describedby="kit-whatsapp-note"
        onClick={() => {
          const kitLabel = kitName || 'Kit Personalizado';
          const title = kitTag ? `*${kitLabel} — ${kitTag}*` : `*${kitLabel}*`;
          const itemsList = items.map((i) => `• ${i.quantity}x ${i.name}`).join('\n');
          const text = `${title} (${kitQuantity}x)\n\n${itemsList}\n\n💰 *${formatCurrency(unitPrice)}/kit*\n📦 Total: *${formatCurrency(total)}*`;
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        }}
      >
        <MessageCircle className="mr-2 h-4 w-4" />
        WhatsApp
      </Button>
      {pdfBlocked && (
        <p id="kit-pdf-note" className="text-center text-xs text-muted-foreground sm:col-span-full">
          {pdfBlocked}
        </p>
      )}
      <p
        id="kit-whatsapp-note"
        className="text-center text-xs text-muted-foreground sm:col-span-full sm:text-right"
      >
        O WhatsApp envia só o texto, sem as fotos.
      </p>
    </div>
  );
}
