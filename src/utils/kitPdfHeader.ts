/**
 * Cabeçalho do PDF do kit, com o cliente escolhido (E747). Mora fora de
 * `kitPdfGenerator.ts` por causa do limite de 500 linhas por arquivo.
 */
import type jsPDF from 'jspdf';
import type { KitIdentity } from '@/lib/kit-builder';
import { hexToRgb, PRIMARY, setFill, setText, WHITE } from './kitPdfPrimitives';

export interface KitPdfClient {
  client_name?: string | null;
  client_company?: string | null;
}

/** A4 210mm menos 14mm de margem de cada lado. */
const LARGURA_UTIL = 182;
const ENTRELINHA = 4.2;

/** O que a tela do kit mostra ("nome — empresa"), sem repetir quando os dois são iguais. */
function rotuloClienteKit(cliente?: KitPdfClient | null): string {
  const partes = [cliente?.client_name, cliente?.client_company]
    .map((parte) => (parte ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return [...new Set(partes)].join(' — ');
}

/** "Cliente: …" em até duas linhas; o que passar é abreviado com reticências. */
function linhasCliente(doc: jsPDF, rotulo: string): string[] {
  if (!rotulo) return [];
  // Mede com a mesma fonte em que a linha é impressa.
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const linhas: string[] = doc.splitTextToSize(`Cliente: ${rotulo}`, LARGURA_UTIL);
  if (linhas.length <= 2) return linhas;
  const [primeira = '', resto = ''] = linhas;
  let segunda = resto;
  while (segunda.length > 1 && doc.getTextWidth(`${segunda}…`) > LARGURA_UTIL) {
    segunda = segunda.slice(0, -1);
  }
  return [primeira, `${segunda.trimEnd()}…`];
}

export function drawHeader(
  doc: jsPDF,
  kitName: string,
  orgName?: string,
  identity?: KitIdentity,
  cliente?: KitPdfClient | null,
): number {
  const accent = hexToRgb(identity?.color) ?? PRIMARY;

  // Identity color stripe (top 2mm) — reflects kit identity color
  setFill(doc, accent);
  doc.rect(0, 0, 210, 2, 'F');

  // A segunda linha do cliente cresce a barra: texto branco fora dela some.
  const clienteLinhas = linhasCliente(doc, rotuloClienteKit(cliente));
  const extra = clienteLinhas.length > 1 ? ENTRELINHA : 0;

  // Main header bar
  setFill(doc, PRIMARY);
  doc.rect(0, 2, 210, 34 + extra, 'F');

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
  clienteLinhas.forEach((linha, i) => doc.text(linha, textStartX, 33 + i * ENTRELINHA));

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

  return 44 + extra;
}
