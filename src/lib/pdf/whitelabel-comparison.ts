/**
 * whitelabel-comparison (C6 #3) — Gera PDF white-label com branding do cliente vinculado.
 * Nome, logo e cores vêm da empresa no CRM (ponte `crm-db-bridge`); sem cliente
 * ou sem marca cadastrada, o cabeçalho sai genérico.
 */
import { selectCrmById } from '@/lib/crm-db';
import { hexesDaMarcaDaEmpresa } from '@/hooks/assistant/useClientBrandSignals';
import { getCompanyDisplayName, type CrmCompany } from '@/types/crm';
import { logger } from '@/lib/logger';

export interface ClientBranding {
  name: string | null;
  logoUrl: string | null;
  brandColor: string | null;
}

export async function fetchClientBranding(clientId: string | null): Promise<ClientBranding | null> {
  if (!clientId) return null;
  try {
    const company = await selectCrmById<CrmCompany>(
      'companies',
      clientId,
      'id, razao_social, nome_fantasia, logo_url, brand_colors, cores_marca',
    );
    if (!company) return null;
    return {
      name: getCompanyDisplayName(company) || null,
      logoUrl: company.logo_url ?? null,
      brandColor: hexesDaMarcaDaEmpresa(company)[0] ?? null,
    };
  } catch (error) {
    logger.warn('[whitelabel-comparison] marca do cliente indisponível', error);
    return null;
  }
}

export async function exportWhitelabelComparisonPDF(opts: {
  targetSelector: string;
  clientId: string | null;
  fileName?: string;
}): Promise<void> {
  const { targetSelector, clientId } = opts;
  const [{ default: jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasMod.default;
  const el = document.querySelector(targetSelector) as HTMLElement | null;
  if (!el) throw new Error('Área de exportação não encontrada');

  const branding = await fetchClientBranding(clientId);
  const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 2, useCORS: true });
  const imgData = canvas.toDataURL('image/png');

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  // Header bar
  const accent = branding?.brandColor ?? '#0f172a';
  const [r, g, b] = hexToRgb(accent);
  pdf.setFillColor(r, g, b);
  pdf.rect(0, 0, pageWidth, 14, 'F');
  const textShade = r * 0.299 + g * 0.587 + b * 0.114 > 160 ? 0 : 255;
  pdf.setTextColor(textShade, textShade, textShade);
  pdf.setFontSize(13);
  pdf.text(
    branding?.name
      ? `Comparação de Produtos — ${branding.name}`
      : 'Comparação de Produtos — Promo Gifts',
    10,
    9,
  );
  pdf.setFontSize(8);
  pdf.text(new Date().toLocaleDateString('pt-BR'), pageWidth - 30, 9);

  // Logo do cliente (se houver)
  if (branding?.logoUrl) {
    try {
      const logoData = await fetchImageAsDataUrl(branding.logoUrl);
      if (logoData) {
        const { width, height, fileType } = pdf.getImageProperties(logoData);
        const scale = Math.min(18 / width, 10 / height);
        pdf.setFillColor(255, 255, 255);
        pdf.rect(pageWidth - 51, 1.5, 20, 11, 'F');
        pdf.addImage(logoData, fileType, pageWidth - 50, 2, width * scale, height * scale);
      }
    } catch (error) {
      logger.warn('[whitelabel-comparison] logo do cliente não entrou no PDF', error);
    }
  }

  pdf.setTextColor(0, 0, 0);
  const imgWidth = pageWidth - 20;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  if (imgHeight < pageHeight - 25) {
    pdf.addImage(imgData, 'PNG', 10, 20, imgWidth, imgHeight);
  } else {
    let position = 20;
    let remaining = imgHeight;
    const sliceHeight = pageHeight - 25;
    while (remaining > 0) {
      pdf.addImage(imgData, 'PNG', 10, position - (imgHeight - remaining), imgWidth, imgHeight);
      remaining -= sliceHeight;
      if (remaining > 0) {
        pdf.addPage();
        position = 10;
      }
    }
  }
  pdf.save(opts.fileName ?? `comparacao-${new Date().toISOString().slice(0, 10)}.pdf`);
}

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/.{1,2}/g);
  if (!m || m.length < 3) return [15, 23, 42];
  return [parseInt(m[0], 16), parseInt(m[1], 16), parseInt(m[2], 16)];
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    const blob = await res.blob();
    if (!res.ok || !blob.type.startsWith('image/')) return null;
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result as string);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
