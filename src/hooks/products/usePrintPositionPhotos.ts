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
 * ("92717_112_1_1_1.png", 112 = código de cor do fornecedor, o mesmo de
 * `product_variants.color_code`). `pickAreaPhoto` faz essa ligação pelo nome.
 *
 * Anon não tem SELECT em `product_images`: sem sessão devolve vazio.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface PrintPositionPhoto {
  filename: string;
  url: string;
}

export interface PrintPositionPhotos {
  photos: PrintPositionPhoto[];
  /** Código de cor do fornecedor por variação (product_variants.color_code). */
  colorCodeByVariant: Record<string, string>;
}

export interface PickedAreaPhoto {
  url: string;
  /** true quando a foto é da cor escolhida; false quando é de outra cor do mesmo produto. */
  corExata: boolean;
}

interface PhotoRow {
  filename: string | null;
  url_cdn: string | null;
}

interface VariantRow {
  id: string;
  color_code: string | null;
}

const BASE_RE = /^([^_]+)_(\d+_\d+_\d+)\.png$/i;
const VAZIO: PrintPositionPhotos = { photos: [], colorCodeByVariant: {} };

/**
 * Escolhe a foto da área para uma posição.
 * A cor sai do NOME do arquivo (código de cor do fornecedor), não de `product_images.variant_id`:
 * em produção ~10% dessas fotos estão ligadas à variação de outra cor (medido em 16/12/2026).
 * Ordem: cor escolhida → qualquer cor do produto. Com vários arquivos na posição, usa o
 * primeiro que tiver foto.
 */
export function pickAreaPhoto(
  arquivosArea: string[],
  photos: PrintPositionPhoto[],
  colorCode?: string | null,
): PickedAreaPhoto | null {
  const alvo = (colorCode ?? '').trim().toLowerCase();
  for (const base of arquivosArea) {
    const m = BASE_RE.exec(base.trim());
    if (!m) continue;
    const prefixo = `${m[1]}_`.toLowerCase();
    const sufixo = `_${m[2]}.png`.toLowerCase();
    const candidatas = photos
      .map((p) => {
        const f = p.filename.toLowerCase();
        if (!f.startsWith(prefixo) || !f.endsWith(sufixo)) return null;
        const cor = f.slice(prefixo.length, f.length - sufixo.length);
        return cor.length > 0 && !cor.includes('_') ? { ...p, cor } : null;
      })
      .filter((p): p is PrintPositionPhoto & { cor: string } => p !== null);
    if (candidatas.length === 0) continue;
    const exata = alvo ? candidatas.find((p) => p.cor === alvo) : undefined;
    if (exata) return { url: exata.url, corExata: true };
    const ordenadas = [...candidatas].sort((a, b) => a.filename.localeCompare(b.filename));
    return { url: ordenadas[0].url, corExata: false };
  }
  return null;
}

export function usePrintPositionPhotos(productId: string | undefined, enabled = true) {
  return useQuery<PrintPositionPhotos>({
    queryKey: ['print-position-photos', productId],
    queryFn: async () => {
      if (!productId) return VAZIO;
      if (!(await supabase.auth.getSession()).data.session) return VAZIO;
      const [fotos, variantes] = await Promise.all([
        supabase
          .from('product_images')
          .select('filename, url_cdn')
          .eq('product_id', productId)
          .eq('is_active', true)
          .like('cloudflare_image_id', 'spot-pa-%')
          .limit(1000),
        supabase.from('product_variants').select('id, color_code').eq('product_id', productId),
      ]);
      if (fotos.error) {
        logger.warn(
          '[usePrintPositionPhotos] Falha ao buscar fotos da área de gravação:',
          fotos.error,
        );
        return VAZIO;
      }
      if (variantes.error) {
        logger.warn(
          '[usePrintPositionPhotos] Falha ao buscar as cores das variações:',
          variantes.error,
        );
      }
      const colorCodeByVariant: Record<string, string> = {};
      for (const v of (variantes.data ?? []) as VariantRow[]) {
        if (v.color_code) colorCodeByVariant[v.id] = v.color_code;
      }
      return {
        photos: ((fotos.data ?? []) as PhotoRow[])
          .filter((r): r is { filename: string; url_cdn: string } =>
            Boolean(r.filename && r.url_cdn),
          )
          .map((r) => ({ filename: r.filename, url: r.url_cdn })),
        colorCodeByVariant,
      };
    },
    enabled: enabled && !!productId,
    staleTime: 10 * 60 * 1000,
  });
}
