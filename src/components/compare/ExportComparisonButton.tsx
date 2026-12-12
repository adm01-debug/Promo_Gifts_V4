/**
 * ExportComparisonButton — Exporta comparação em PDF (A4 paisagem) / PNG / CSV.
 */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Download, FileText, Image as ImageIcon, FileSpreadsheet, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Product } from '@/types/product-catalog';

import { logger } from '@/lib/logger';
import { exportWhitelabelComparisonPDF } from '@/lib/pdf/whitelabel-comparison';
interface Props {
  products: Product[];
  targetSelector?: string; // CSS selector for PNG capture
  formatCurrency: (v: number) => string;
  /** Cliente CRM escolhido na tela: leva a marca dele para o cabeçalho do PDF. */
  clientId?: string | null;
}

export function ExportComparisonButton({
  products,
  targetSelector = '#compare-export-area',
  formatCurrency: _formatCurrency,
  clientId = null,
}: Props) {
  const [busy, setBusy] = useState(false);

  const exportCSV = () => {
    const headers = ['SKU', 'Nome', 'Preço', 'Qtd. mín.', 'Estoque', 'Cores', 'Categoria'];
    const rows = products.map((p) => [
      p.sku ?? '',
      p.name,
      p.price,
      p.minQuantity,
      p.stock,
      p.colors?.length ?? 0,
      p.category?.name ?? '',
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comparacao-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado');
  };

  const exportPNG = async () => {
    setBusy(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const el = document.querySelector(targetSelector) as HTMLElement | null;
      if (!el) {
        toast.error('Área não encontrada');
        return;
      }
      const canvas = await html2canvas(el, { backgroundColor: '#ffffff', scale: 2, useCORS: true });
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `comparacao-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('PNG exportado');
      });
    } catch (e) {
      logger.error('Comparison PNG export failed', e);
      toast.error('Falha ao exportar PNG');
    } finally {
      setBusy(false);
    }
  };

  const exportPDF = async () => {
    setBusy(true);
    try {
      if (!document.querySelector(targetSelector)) {
        toast.error('Área não encontrada');
        return;
      }
      // Cabeçalho white-label: barra na cor da marca, nome e logo do cliente
      // vinculado (companies.brand_color / brand_logo_url). Sem cliente, ou sem
      // marca cadastrada, o PDF sai com o cabeçalho genérico Promo Gifts.
      await exportWhitelabelComparisonPDF({
        targetSelector,
        clientId,
        fileName: `comparacao-${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      toast.success('PDF exportado');
    } catch (e) {
      logger.error('Comparison PDF export failed', e);
      toast.error('Falha ao exportar PDF');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={busy}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={exportPDF}>
          <FileText className="mr-2 h-4 w-4" /> PDF (paisagem)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportPNG}>
          <ImageIcon className="mr-2 h-4 w-4" /> PNG (imagem)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportCSV}>
          <FileSpreadsheet className="mr-2 h-4 w-4" /> CSV (planilha)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
