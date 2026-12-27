/**
 * PDF de uma imagem de mockup em folha A4. Único gerador dos três botões que já
 * existiam (menu do resultado, histórico e ficha de aprovação).
 */

export interface MockupPdfImage {
  /** Data URL ou elemento já carregado. */
  data: HTMLImageElement | string;
  format: 'JPEG' | 'PNG';
  width: number;
  height: number;
}

export interface MockupPdfOptions {
  fileName: string;
  heading?: { title: string; subtitle?: string };
  /** `top` encosta a imagem no alto da folha (ficha); o padrão é centralizar. */
  align?: 'center' | 'top';
}

const MARGIN_MM = 10;
const HEADING_MM = 22;

export async function saveMockupPdf(image: MockupPdfImage, options: MockupPdfOptions) {
  const { jsPDF } = await import('jspdf');
  const orientation = image.width > image.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const { heading } = options;
  const margin = heading ? MARGIN_MM : 0;
  const top = heading ? HEADING_MM : 0;
  const areaWidth = pageWidth - margin * 2;
  const areaHeight = pageHeight - top - margin;

  const scale = Math.min(areaWidth / image.width, areaHeight / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const x = margin + (areaWidth - width) / 2;
  const y = top + (options.align === 'top' ? 0 : (areaHeight - height) / 2);

  if (heading) {
    pdf.setFontSize(16);
    pdf.text(heading.title, MARGIN_MM, 12);
    if (heading.subtitle) {
      pdf.setFontSize(10);
      pdf.setTextColor(120);
      pdf.text(heading.subtitle, MARGIN_MM, 18);
    }
  }

  pdf.addImage(image.data, image.format, x, y, width, height, undefined, 'FAST');
  pdf.save(
    options.fileName.toLowerCase().endsWith('.pdf') ? options.fileName : `${options.fileName}.pdf`,
  );
}
