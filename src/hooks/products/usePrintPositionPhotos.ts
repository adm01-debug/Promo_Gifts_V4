/**
 * usePrintPositionPhotos
 *
 * Fotos da área de gravação do fornecedor Spot ("picotado": o produto, na cor,
 * com a área de impressão marcada). Ficam em `product_images` com
 * `cloudflare_image_id` no padrão `spot-pa-{ref}_{cor}_{comp}_{local}_{opção}`
 * (medallion/midia/INVENTARIO_E_ARQUITETURA_MIDIA.md §11.1).
 *
 * A posição do fornecedor (`product_print_positions.area_image`) guarda o
 * arquivo SEM a cor ("92717_1_1_1.png"); a foto existe uma por cor
 * ("92717_112_1_1_1.png"). `pickAreaPhoto` faz essa ligação pelo nome.
 *
 * Anon não tem SELECT em `product_images`: sem sessão devolve vazio.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface PrintPositionPhoto {
  filename: string;
  url: string;
  variantId: string | null;
}

export interface PickedAreaPhoto {
  url: string;
  /** true quando a foto é da cor escolhida; false quando é de outra cor do mesmo produto. */
  corExata: boolean;
}

interface PhotoRow {
  filename: string | null;
  url_cdn: string | null;
  variant_id: string | null;
}

const BASE_RE = /^([^_]+)_(\d+_\d+_\d+)\.png$/i;

/** Código de cor do fornecedor a partir do SKU da variação ("94629-110" → "110"). */
export function colorCodeFromSku(sku: string | null | undefined): string | null {
  const m = /-([0-9A-Za-z]+)$/.exec((sku ?? '').trim());
  return m ? m[1] : null;
}

/**
 * Escolhe a foto da área para uma posição.
 * Ordem: cor escolhida (pela variação ou pelo código de cor) → qualquer cor do produto.
 * Com vários arquivos na posição, usa o primeiro que tiver foto.
 */
export function pickAreaPhoto(
  arquivosArea: string[],
  photos: PrintPositionPhoto[],
  selecao: { variantId?: string | null; colorCode?: string | null } = {},
): PickedAreaPhoto | null {
  for (const base of arquivosArea) {
    const m = BASE_RE.exec(base.trim());
    if (!m) continue;
    const [, ref, resto] = m;
    const prefixo = `${ref}_`.toLowerCase();
    const sufixo = `_${resto}.png`.toLowerCase();
    const candidatas = photos.filter((p) => {
      const f = p.filename.toLowerCase();
      if (!f.startsWith(prefixo) || !f.endsWith(sufixo)) return false;
      const cor = f.slice(prefixo.length, f.length - sufixo.length);
      return cor.length > 0 && !cor.includes('_');
    });
    if (candidatas.length === 0) continue;
    const corDe = (p: PrintPositionPhoto) =>
      p.filename.slice(prefixo.length, p.filename.length - sufixo.length).toLowerCase();
    const exata =
      (selecao.variantId && candidatas.find((p) => p.variantId === selecao.variantId)) ||
      (selecao.colorCode &&
        candidatas.find((p) => corDe(p) === (selecao.colorCode ?? '').toLowerCase())) ||
      null;
    if (exata) return { url: exata.url, corExata: true };
    const ordenadas = [...candidatas].sort((a, b) => a.filename.localeCompare(b.filename));
    return { url: ordenadas[0].url, corExata: false };
  }
  return null;
}

export function usePrintPositionPhotos(productId: string | undefined, enabled = true) {
  return useQuery<PrintPositionPhoto[]>({
    queryKey: ['print-position-photos', productId],
    queryFn: async () => {
      if (!productId) return [];
      if (!(await supabase.auth.getSession()).data.session) return [];
      const { data, error } = await supabase
        .from('product_images')
        .select('filename, url_cdn, variant_id')
        .eq('product_id', productId)
        .eq('is_active', true)
        .like('cloudflare_image_id', 'spot-pa-%')
        .limit(1000);
      if (error) {
        logger.warn('[usePrintPositionPhotos] Falha ao buscar fotos da área de gravação:', error);
        return [];
      }
      return ((data ?? []) as PhotoRow[])
        .filter((r): r is PhotoRow & { filename: string; url_cdn: string } =>
          Boolean(r.filename && r.url_cdn),
        )
        .map((r) => ({ filename: r.filename, url: r.url_cdn, variantId: r.variant_id }));
    },
    enabled: enabled && !!productId,
    staleTime: 10 * 60 * 1000,
  });
}
