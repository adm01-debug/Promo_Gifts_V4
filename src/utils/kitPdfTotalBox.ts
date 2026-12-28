/** Caixa de totais do PDF do kit, com o desconto por quantidade em linha própria. */
import type { jsPDF } from 'jspdf';
import type { calculateTotalKitPrice } from '@/lib/kit-builder';
import type { KitDiscountResult } from '@/lib/kit-builder/quantity-discount';
import { formatCurrency } from '@/lib/format';
import { GRAY_500, PERSONALIZATION, PRIMARY, setText } from './kitPdfPrimitives';

export function drawKitTotalBox(
  doc: jsPDF,
  pricing: ReturnType<typeof calculateTotalKitPrice>,
  kitQuantity: number,
  top: number,
  discount?: KitDiscountResult | null,
): number {
  const applied = discount && discount.percent > 0 ? discount : null;
  const extra = applied ? 6 : 0;
  const total = applied ? applied.total : pricing.total;
  const unitPrice = kitQuantity > 0 ? total / kitQuantity : 0;
  // A caixa inteira (com a frase abaixo dela) precisa caber antes do rodapé.
  if (top + 32 + extra > doc.internal.pageSize.getHeight() - 15) {
    doc.addPage();
    top = 20;
  }

  doc.setFillColor(245, 247, 250);
  doc.roundedRect(110, top, 86, 24 + extra, 2, 2, 'F');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_500);
  // `pricing.subtotal` ja inclui a personalizacao (linha propria logo abaixo);
  // `pricing.productsPrice` e o que a linha de produtos deve mostrar.
  doc.text(`Produtos (${kitQuantity} kit${kitQuantity > 1 ? 's' : ''})`, 114, top + 7);
  doc.text(formatCurrency(pricing.productsPrice), 192, top + 7, { align: 'right' });

  if (pricing.personalizationPrice > 0) {
    doc.text('Personalização', 114, top + 13);
    setText(doc, PERSONALIZATION);
    doc.text(formatCurrency(pricing.personalizationPrice), 192, top + 13, { align: 'right' });
  }

  if (applied) {
    setText(doc, GRAY_500);
    doc.text(`Desconto por quantidade (${applied.percent}%)`, 114, top + 19);
    doc.text(`- ${formatCurrency(applied.amount)}`, 192, top + 19, { align: 'right' });
  }

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  setText(doc, PRIMARY);
  doc.text('TOTAL', 114, top + 21 + extra);
  doc.text(formatCurrency(total), 192, top + 21 + extra, { align: 'right' });

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_500);
  doc.text(`(${formatCurrency(unitPrice)}/kit)`, 140, top + 21 + extra);
  doc.text('Frete e tributos não estão incluídos neste total.', 192, top + 28 + extra, {
    align: 'right',
  });

  return top + 32 + extra;
}
