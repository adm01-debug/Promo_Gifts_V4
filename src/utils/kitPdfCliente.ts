/**
 * Nome do cliente no cabeçalho do PDF do kit (E747).
 *
 * Mora em arquivo próprio porque `kitPdfGenerator.ts` encosta no limite de 500
 * linhas do repositório; desenho e normalização não mudam o resto do gerador.
 */
import type jsPDF from 'jspdf';
import { setText, WHITE } from './kitPdfPrimitives';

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

/** Corta a linha na largura dada mantendo o máximo de texto + reticências. */
function abreviarLinha(doc: jsPDF, texto: string, largura: number): string {
  let cortada = texto;
  while (cortada.length > 1 && doc.getTextWidth(`${cortada}…`) > largura) {
    cortada = cortada.slice(0, -1);
  }
  return `${cortada.trimEnd()}…`;
}

/**
 * Linha "Cliente: <nome>" no rodapé da barra do cabeçalho. O nome é quebrado
 * em até duas linhas na largura útil para não invadir a margem nem o resto do
 * documento; o nome longo demais é abreviado com reticências.
 */
export function drawHeaderCliente(doc: jsPDF, cliente: string, y: number): void {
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
