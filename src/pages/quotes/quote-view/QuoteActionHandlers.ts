/**
 * QuoteViewPage action handlers — extracted for modularity
 */
import { generateProposalPDFv2, downloadPDF } from '@/utils/proposalPdfReactGenerator';
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';
import type { Quote } from '@/hooks/quotes';
import { toast } from 'sonner';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { normalizeCnpj } from '@/utils/masks';
import { clientTotal } from '@/lib/sourced-item/item';

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// BUG-048c: use p.total_cost directly — it's pre-computed by the DB trigger.
// round(round(x/n)*n) ≠ x for non-divisible values; qty param kept for compat.
export function calcPersTotal(totalCost: number, _qty?: number): number {
  return totalCost;
}

export function formatCNPJ(cnpj: string): string {
  const digits = normalizeCnpj(cnpj);
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  return cnpj;
}

export async function handleDownloadPDF(
  proposalData: ProposalTemplateData | null,
  quote: Quote | null,
): Promise<void> {
  if (!proposalData || !quote) return;
  const blob = await generateProposalPDFv2(proposalData, {
    isDraft: (quote.status as string) === 'draft',
  });
  downloadPDF(blob, `proposta-${(quote.quote_number || 'sem-numero').replace(/\s+/g, '')}.pdf`);
  toast.success('PDF gerado com sucesso!');
}

/**
 * Monta a conversa de WhatsApp com o resumo da proposta. Sem link: o orçamento não
 * abre fora do sistema (decisão do dono, 27/12/2026).
 */
export function buildWhatsAppUrl(quote: Quote): string {
  // Item sem preço não entra na conta: a mensagem avisa em vez de mostrar um total menor calado.
  const total = clientTotal(quote.items ?? [], quote.total || 0, formatCurrency);
  const lines = [
    `📋 *Proposta Comercial ${quote.quote_number || ''}*`,
    '',
    `💰 Valor Total: *${total.value}*${total.note ? ` (${total.note})` : ''}`,
  ];
  if (quote.valid_until) {
    lines.push(
      `📅 Válida até: ${format(parseISO(quote.valid_until), 'dd/MM/yyyy', { locale: ptBR })}`,
    );
  }
  lines.push('', 'Qualquer dúvida, estou à disposição! 😊');
  const message = encodeURIComponent(lines.join('\n'));
  const phone = quote.client_phone?.replace(/\D/g, '') ?? '';
  return phone ? `https://wa.me/55${phone}?text=${message}` : `https://wa.me/?text=${message}`;
}
