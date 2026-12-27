/** Linha "Cliente" do PDF do kit: só o nome, sem documento, telefone ou e-mail. */
import type { jsPDF } from 'jspdf';
import { GRAY_800, setText } from './kitPdfPrimitives';

export interface KitPdfClient {
  client_company?: string;
  client_name?: string;
}

export function drawClientName(doc: jsPDF, client: KitPdfClient | undefined, y: number): number {
  const names = [client?.client_name, client?.client_company]
    .map((name) => name?.trim())
    .filter(Boolean);
  if (names.length === 0) return y;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  setText(doc, GRAY_800);
  const lines: string[] = doc.splitTextToSize(`Cliente: ${[...new Set(names)].join(' — ')}`, 182);
  doc.text(lines, 14, y);
  return y + lines.length * 5 + 3;
}
