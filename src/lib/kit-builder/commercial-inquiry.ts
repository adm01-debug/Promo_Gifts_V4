/**
 * Mensagem de apoio comercial a partir do Kit Maker.
 *
 * Antes, "Falar com o comercial" no passo de caixa apenas navegava para
 * /orcamentos, sem nada do kit: quem não achou caixa compatível caía numa
 * lista vazia e precisava remontar tudo. Agora a mesma ação abre o WhatsApp
 * com a composição do kit na mensagem, no mesmo padrão do botão WhatsApp do
 * resumo (src/components/kit-builder/kit-summary/KitActionsBar.tsx).
 */
export interface CommercialInquiryItem {
  name: string;
  quantity: number;
}

export type CommercialInquiryReason =
  | 'custom'
  | 'no-boxes-available'
  | 'no-compatible-box';

const REASON_TEXT: Record<Exclude<CommercialInquiryReason, 'custom'>, string> = {
  'no-compatible-box': 'nenhuma caixa atende à composição atual do meu kit',
  'no-boxes-available': 'nenhuma caixa está disponível com os filtros atuais para o meu kit',
};

export interface CommercialInquiryInput {
  kitName?: string | null;
  items?: readonly CommercialInquiryItem[] | null;
  reason?: CommercialInquiryReason;
  /** Texto livre; só é usado quando `reason` = 'custom'. */
  customReason?: string;
}

export function buildCommercialInquiryMessage(input: CommercialInquiryInput = {}): string {
  const reason =
    input.reason === 'custom'
      ? (input.customReason?.trim() || 'preciso de ajuda com este kit')
      : REASON_TEXT[input.reason ?? 'no-compatible-box'];

  const title = `*${input.kitName?.trim() || 'Kit Personalizado'}*`;
  const items = (input.items ?? []).filter(
    (item) => Number.isFinite(item.quantity) && item.quantity > 0,
  );

  const lines = [`Olá! Preciso de ajuda: ${reason}.`, '', title, ''];
  if (items.length === 0) {
    lines.push('• (kit ainda sem itens na composição)');
  } else {
    lines.push(...items.map((item) => `• ${item.quantity}x ${item.name}`));
    lines.push('', `Total de itens: ${items.length} linha(s) na composição.`);
  }
  return lines.join('\n');
}

export function buildCommercialInquiryUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** Abre o WhatsApp com a composição do kit (sem número: o usuário escolhe o contato). */
export function openCommercialInquiry(
  kitName: string | null | undefined,
  kitItems: readonly CommercialInquiryItem[],
  noBoxesAvailable: boolean,
): void {
  const message = buildCommercialInquiryMessage({
    kitName,
    items: kitItems.map((item) => ({ name: item.name, quantity: item.quantity })),
    reason: noBoxesAvailable ? 'no-boxes-available' : 'no-compatible-box',
  });
  window.open(buildCommercialInquiryUrl(message), '_blank', 'noopener,noreferrer');
}
