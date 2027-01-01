/**
 * Kit PDF Generator
 * Generates a professional PDF for an assembled kit with composition,
 * price breakdown, and personalization details.
 */

import jsPDF from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { toast } from 'sonner';
import {
  calculateTotalKitPrice,
  formatCurrency,
  formatDimensions,
  formatVolume,
  generatePriceBreakdown,
  type KitIdentity,
  type KitState,
} from '@/lib/kit-builder';
import {
  formatKitLinePrice,
  hasKnownKitPrices,
  KIT_UNKNOWN_PRICE_MESSAGE,
  KIT_UNPRICED_PERSONALIZATION_MESSAGE,
} from '@/lib/kit-builder/pricing-availability';
import { formatPlanForClient, type FreightPlan } from '@/lib/freight';
import {
  GRAY_500,
  GRAY_800,
  hexToRgb,
  PERSONALIZATION,
  PRIMARY,
  resolveItemPersonalization,
  setFill,
  setText,
  WHITE,
} from './kitPdfPrimitives';
import { drawFooter } from './kitPdfFooter';

/** Largura útil do cabeçalho (A4 210mm menos 14mm de margem de cada lado). */
const CLIENTE_LARGURA_MAX = 182;

/**
 * Nome do cliente para o cabeçalho (E747). Devolve null quando não há nome
 * preenchido — aí o campo não aparece no PDF.
 */
export function resolverClientePdf(cliente?: string | null): string | null {
  const nome = (cliente ?? '').replace(/\s+/g, ' ').trim();
  return nome.length > 0 ? nome : null;
}

interface KitPdfOptions {
  kitState: KitState;
  kitQuantity: number;
  /** Defaults to `kitState.name` when omitted. */
  kitName?: string;
  orgName?: string;
  /** Plano de volumes do frete, quando calculado: entra no PDF como total ao cliente. */
  freightPlan?: FreightPlan | null;
  /**
   * Cliente escolhido na tela do kit (nome e/ou empresa). Só o nome vai para o
   * cabeçalho; vazio ou só espaços não imprime o campo (E747).
   */
  clientLabel?: string | null;
}

/**
 * Linha "Cliente: <nome>" no rodapé da barra do cabeçalho. O nome é quebrado
 * em até duas linhas na largura útil para não invadir a margem nem o resto do
 * documento; o nome longo demais é abreviado com reticências.
 */
function drawHeaderCliente(doc: jsPDF, cliente: string, y: number): void {
  // Largura útil do A4 (210mm - 2x14mm de margem). O prefixo conta no limite da
  // primeira linha para o texto nunca invadir a margem direita.
  // A medição usa a mesma fonte com que o nome é impresso (o cabeçalho acima
  // deixou fonte/tamanho de outros textos).
  setText(doc, WHITE);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const prefixo = 'Cliente: ';
  const prefixoLargura = doc.getTextWidth(prefixo);
  const primeiraLargura = Math.max(40, CLIENTE_LARGURA_MAX - prefixoLargura);
  const linhas = doc.splitTextToSize(cliente, primeiraLargura);
  const linhasTexto: string[] = Array.isArray(linhas) ? linhas : [String(linhas)];

  // O nome inteiro entra pelo que couber: até 2 linhas; o que passar disso
  // (ou ficar mais largo que a largura útil) é abreviado com reticências.
  let primeira = linhasTexto[0] ?? '';
  let segunda = linhasTexto[1] ?? '';
  const longo = linhasTexto.length > 1 &&
    linhasTexto.slice(1).some((linha) => doc.getTextWidth(linha) > CLIENTE_LARGURA_MAX);
  if (longo || linhasTexto.length > 2) {
    if (doc.getTextWidth(primeira) > primeiraLargura) {
      primeira = abreviarLinha(doc, primeira, primeiraLargura);
    }
    segunda = abreviarLinha(doc, linhasTexto.slice(1).join(' '), CLIENTE_LARGURA_MAX);
  }

  doc.text(`${prefixo}${primeira}`, 14, y);

  if (segunda) {
    doc.text(segunda, 14, y + 4.2);
  }
}

/** Corta a linha na largura dada mantendo o máximo de texto + reticências. */
function abreviarLinha(doc: jsPDF, texto: string, largura: number): string {
  let cortada = texto;
  while (cortada.length > 1 && doc.getTextWidth(`${cortada}…`) > largura) {
    cortada = cortada.slice(0, -1);
  }
  return `${cortada.trimEnd()}…`;
}
function drawHeader(doc: jsPDF, kitName: string, orgName?: string, identity?: KitIdentity): number {
  const accent = hexToRgb(identity?.color) ?? PRIMARY;

  // Identity color stripe (top 2mm) — reflects kit identity color
  setFill(doc, accent);
  doc.rect(0, 0, 210, 2, 'F');

  // Main header bar
  setFill(doc, PRIMARY);
  doc.rect(0, 2, 210, 34, 'F');

  const textStartX = 14;

  setText(doc, WHITE);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(kitName, textStartX, 18);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const dateStr = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  doc.text(`Gerado em ${dateStr}${orgName ? ` • ${orgName}` : ''}`, textStartX, 28);

  // Identity tag pill (right side, above the badge)
  if (identity?.tag) {
    setFill(doc, accent);
    const tagText = identity.tag.toUpperCase();
    doc.setFontSize(7);
    const tagW = doc.getTextWidth(tagText) + 6;
    doc.roundedRect(196 - tagW, 10, tagW, 6, 1.5, 1.5, 'F');
    setText(doc, WHITE);
    doc.text(tagText, 196 - tagW / 2, 14.2, { align: 'center' });
  }

  // Right-aligned badge
  setText(doc, WHITE);
  doc.setFontSize(8);
  doc.text('FICHA DO KIT', 196, 22, { align: 'right' });

  return 44;
}

function drawSectionTitle(doc: jsPDF, title: string, y: number): number {
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  setText(doc, GRAY_800);
  doc.text(title, 14, y);

  // Underline
  doc.setDrawColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.setLineWidth(0.6);
  doc.line(14, y + 2, 60, y + 2);

  return y + 10;
}

function drawKpiCards(doc: jsPDF, kitState: KitState, kitQuantity: number, y: number): number {
  const { items, personalization, totalWeight, box } = kitState;
  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const personalizedCount =
    (personalization.box.enabled ? 1 : 0) +
    items.filter((item) => resolveItemPersonalization(personalization, item)?.enabled).length;

  const cards = [
    { label: 'Embalagem', value: '1', sub: box?.name ?? '-' },
    { label: 'Itens', value: String(totalItems), sub: `${items.length} diferentes` },
    {
      label: 'Personalizações',
      value: String(personalizedCount),
      sub: personalizedCount === 1 ? 'item' : 'itens',
    },
    {
      label: 'Peso estimado',
      value: totalWeight >= 1000 ? `${(totalWeight / 1000).toFixed(1)}kg` : `${totalWeight}g`,
      sub: `x${kitQuantity} kits`,
    },
  ];

  const cardW = 43;
  const gap = 4;
  const startX = 14;

  cards.forEach((card, i) => {
    const x = startX + i * (cardW + gap);
    // Card bg
    doc.setFillColor(245, 247, 250);
    doc.roundedRect(x, y, cardW, 26, 2, 2, 'F');

    // Value
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    setText(doc, GRAY_800);
    doc.text(card.value, x + cardW / 2, y + 12, { align: 'center' });

    // Label
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    setText(doc, GRAY_500);
    doc.text(card.label, x + cardW / 2, y + 18, { align: 'center' });

    // Sub
    doc.setFontSize(6);
    doc.text(card.sub, x + cardW / 2, y + 23, { align: 'center' });
  });

  return y + 34;
}

function drawCompositionTable(doc: jsPDF, kitState: KitState, y: number): number {
  const { box, items, personalization } = kitState;

  const rows: string[][] = [];

  // `formatKitLinePrice` prints the unavailable-price marker instead of a fake
  // R$ 0,00 whenever `priceKnown === false`.
  if (box) {
    rows.push([
      `Caixa: ${box.name}`,
      box.sku || '-',
      box.material ?? '-',
      '1',
      formatKitLinePrice(box),
      personalization.box.enabled ? (personalization.box.techniqueName ?? 'Sim') : '-',
    ]);
  }

  items.forEach((item) => {
    const itemP = resolveItemPersonalization(personalization, item);
    rows.push([
      `${item.name}${item.isOptional ? ' (Opcional)' : ''}`,
      item.sku || '-',
      item.material ?? '-',
      String(item.quantity),
      formatKitLinePrice(item),
      itemP?.enabled ? (itemP.techniqueName ?? 'Sim') : '-',
    ]);
  });

  autoTable(doc, {
    startY: y,
    head: [['Item', 'SKU', 'Material', 'Qtd', 'Preço Unit.', 'Personalização']],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: PRIMARY,
      textColor: WHITE,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: GRAY_800,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 55 },
      3: { halign: 'center', cellWidth: 14 },
      4: { halign: 'right', cellWidth: 24 },
      5: { cellWidth: 30 },
    },
    margin: { left: 14, right: 14 },
  });

  return doc.lastAutoTable.finalY + 8;
}

function drawPersonalizationDetails(doc: jsPDF, kitState: KitState, y: number): number {
  const { personalization, box, items } = kitState;

  const entries: {
    colors: string;
    dimensions: string;
    name: string;
    price: string;
    technique: string;
  }[] = [];

  if (personalization.box.enabled && box) {
    entries.push({
      name: `Caixa: ${box.name}`,
      technique: personalization.box.techniqueName ?? '-',
      colors: personalization.box.colors ? `${personalization.box.colors} cor(es)` : '-',
      dimensions:
        personalization.box.width && personalization.box.height
          ? `${personalization.box.width}x${personalization.box.height}cm`
          : '-',
      price: personalization.box.estimatedPrice
        ? formatCurrency(personalization.box.estimatedPrice)
        : '-',
    });
  }

  items.forEach((item) => {
    const p = resolveItemPersonalization(personalization, item);
    if (p?.enabled) {
      entries.push({
        name: item.name,
        technique: p.techniqueName ?? '-',
        colors: p.colors ? `${p.colors} cor(es)` : '-',
        dimensions: p.width && p.height ? `${p.width}x${p.height}cm` : '-',
        price: p.estimatedPrice ? `${formatCurrency(p.estimatedPrice)}/un` : '-',
      });
    }
  });

  if (entries.length === 0) return y;

  y = drawSectionTitle(doc, 'Detalhes de Personalização', y);

  autoTable(doc, {
    startY: y,
    head: [['Item', 'Técnica', 'Cores', 'Área', 'Custo/un']],
    body: entries.map((e) => [e.name, e.technique, e.colors, e.dimensions, e.price]),
    theme: 'grid',
    headStyles: {
      fillColor: PERSONALIZATION,
      textColor: WHITE,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: GRAY_800,
    },
    margin: { left: 14, right: 14 },
  });

  return doc.lastAutoTable.finalY + 8;
}

function drawPriceBreakdown(
  doc: jsPDF,
  kitState: KitState,
  kitQuantity: number,
  y: number,
): number {
  const { box, items, personalization } = kitState;

  y = drawSectionTitle(doc, 'Detalhamento de Preços', y);

  // A single unavailable catalog price makes every total below it fiction —
  // the screen hides the numbers (KitPricingCard) and so does the PDF.
  if (!hasKnownKitPrices(kitState)) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    setText(doc, GRAY_500);
    const lines: string[] = doc.splitTextToSize(KIT_UNKNOWN_PRICE_MESSAGE, 182);
    doc.text(lines, 14, y);
    return y + lines.length * 4 + 6;
  }

  const breakdown = generatePriceBreakdown(box, items, personalization, kitQuantity);
  const pricing = calculateTotalKitPrice(box, items, personalization, kitQuantity);

  // Personalização habilitada sem preço somaria R$ 0 ao total: não imprime
  // número falso, como no preço de catálogo desconhecido acima.
  if (!pricing.personalizationPriced) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    setText(doc, GRAY_500);
    const lines: string[] = doc.splitTextToSize(KIT_UNPRICED_PERSONALIZATION_MESSAGE, 182);
    doc.text(lines, 14, y);
    return y + lines.length * 4 + 6;
  }

  const rows = breakdown.map((item) => {
    // `label` already carries the "↳ Gravação:" marker on personalization rows.
    const label = item.isPersonalization ? `   ${item.label}` : item.label;
    const setupFloor = item.setupFloor ?? 0;
    return [
      setupFloor > 0
        ? `${label}\n   Piso/setup considerado: ${formatCurrency(setupFloor)} (não aditivo)`
        : label,
      item.quantity ? String(item.quantity) : '-',
      formatCurrency(item.unitPrice),
      formatCurrency(item.totalPrice),
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['Descrição', 'Qtd', 'Preço Unit.', 'Subtotal']],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: GRAY_800,
      textColor: WHITE,
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: GRAY_800,
    },
    columnStyles: {
      1: { halign: 'center', cellWidth: 18 },
      2: { halign: 'right', cellWidth: 26 },
      3: { halign: 'right', cellWidth: 26 },
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data: CellHookData) => {
      // Destaca as linhas indentadas de personalização
      if (data.section === 'body' && String(data.cell.raw).startsWith('   ↳')) {
        data.cell.styles.textColor = PERSONALIZATION;
        data.cell.styles.fontStyle = 'italic';
      }
    },
  });

  const finalTableY = doc.lastAutoTable.finalY;

  // Total box
  const totalBoxY = finalTableY + 4;
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(110, totalBoxY, 86, 24, 2, 2, 'F');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_500);
  // `pricing.subtotal` inclui a personalizacao (linha propria logo abaixo);
  // `pricing.productsPrice` e o que a linha de produtos deve mostrar.
  // `pricing.subtotal` ja inclui a personalizacao (linha propria logo abaixo);
  // `pricing.productsPrice` e o que a linha de produtos deve mostrar.
  doc.text(`Produtos (${kitQuantity} kit${kitQuantity > 1 ? 's' : ''})`, 114, totalBoxY + 7);
  doc.text(formatCurrency(pricing.productsPrice), 192, totalBoxY + 7, { align: 'right' });

  if (pricing.personalizationPrice > 0) {
    doc.text('Personalização', 114, totalBoxY + 13);
    setText(doc, PERSONALIZATION);
    doc.text(formatCurrency(pricing.personalizationPrice), 192, totalBoxY + 13, { align: 'right' });
  }

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  setText(doc, PRIMARY);
  doc.text('TOTAL', 114, totalBoxY + 21);
  doc.text(formatCurrency(pricing.total), 192, totalBoxY + 21, { align: 'right' });

  // Unit price
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_500);
  doc.text(`(${formatCurrency(pricing.unitPrice)}/kit)`, 140, totalBoxY + 21);

  return totalBoxY + 30;
}

/**
 * Linha de volumes do frete no PDF, só o total que o cliente vê na balança:
 * `Volumes para transporte: 4 volumes · 18,4 kg · 0,21 m³` (formatPlanForClient).
 * Nada de código de caixa, ocupação, peso cubado ou avisos — conversa interna
 * fica fora do PDF. Sem plano calculado a linha não aparece.
 */
function drawFreightSummary(
  doc: jsPDF,
  freightPlan: FreightPlan | null | undefined,
  y: number,
): number {
  const clientText = freightPlan ? formatPlanForClient(freightPlan) : '';
  if (!clientText) return y;

  if (y > 210) {
    doc.addPage();
    y = 20;
  }

  y = drawSectionTitle(doc, 'Volumes para transporte', y);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_800);
  doc.text(clientText, 14, y);
  return y + 8;
}

export function generateKitPDF(options: KitPdfOptions): Blob {
  const { kitState, kitQuantity } = options;
  const kitName = options.kitName?.trim() || kitState.name.trim() || 'Kit Personalizado';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let y = drawHeader(doc, kitName, options.orgName, kitState.identity);
  const clientePdf = resolverClientePdf(options.clientLabel);
  if (clientePdf) {
    drawHeaderCliente(doc, clientePdf, y - 11);
  }

  // KPI cards
  y = drawKpiCards(doc, kitState, kitQuantity, y);

  // Composition section
  y = drawSectionTitle(doc, 'Composição do Kit', y);
  y = drawCompositionTable(doc, kitState, y);

  // Box info line
  if (kitState.box) {
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    setText(doc, GRAY_500);
    doc.text(
      `Caixa: ${formatDimensions(kitState.box.internalWidth, kitState.box.internalHeight, kitState.box.internalDepth)} | Volume: ${formatVolume(kitState.box.internalVolume)} | Ocupação: ${kitState.volumeUsagePercent.toFixed(0)}%`,
      14,
      y,
    );
    y += 8;
  }

  // Personalization details
  y = drawPersonalizationDetails(doc, kitState, y);

  // Freight summary (client-facing total, only when the plan was calculated)
  y = drawFreightSummary(doc, options.freightPlan, y);

  // Check if we need a new page for price breakdown
  if (y > 210) {
    doc.addPage();
    y = 20;
  }

  drawPriceBreakdown(doc, kitState, kitQuantity, y);
  drawFooter(doc);

  return doc.output('blob');
}

export function downloadKitPDF(options: KitPdfOptions): void {
  const blob = generateKitPDF(options);
  const fileName = options.kitName?.trim() || options.kitState.name.trim() || 'personalizado';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kit-${fileName.replace(/\s+/g, '-').toLowerCase()}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Entry point used by the Kit Builder button: downloads the file and reports
 * the outcome. The failure toast never carries the raw error text.
 */
export function exportKitPdf(options: KitPdfOptions): void {
  try {
    downloadKitPDF(options);
    toast.success('PDF do kit gerado');
  } catch {
    toast.error('Não foi possível gerar o PDF do kit', {
      description: 'Tente novamente ou revise os dados do kit.',
    });
  }
}
